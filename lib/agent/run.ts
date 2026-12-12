import { prisma } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { callLlm, type ChatMessage } from "@/lib/agent/llm";
import { buildAgentMessages } from "@/lib/agent/prompt";
import { parseAgentJson } from "@/lib/agent/parse";
import { classify } from "@/lib/agent/classify";
import { getSettings } from "@/lib/agent/settings";
import { getReplySettings } from "@/lib/agent/reply-settings";
import { sendLeadReply, type SendLeadReplyInput } from "@/lib/email/send";
import { sendLeadNotification, type LeadNotificationInput } from "@/lib/email/notify";

export type RunAgentDeps = {
  llm: (messages: ChatMessage[]) => Promise<string>;
  send: (input: SendLeadReplyInput) => Promise<void>;
  notify: (input: LeadNotificationInput) => Promise<void>;
};

const defaultDeps: RunAgentDeps = { llm: callLlm, send: sendLeadReply, notify: sendLeadNotification };

// Load-bearing at the pre-send call site: without this catch, a rejected
// notify would jump to runAgentForLead's outer catch and skip the auto-send
// below it — a broken notifier would silently stop client replies going out.
// Exported for direct unit testing — runAgentForLead itself needs Prisma, and
// a test that reimplemented this guard would prove nothing about this code.
export async function notifySafely(deps: RunAgentDeps, input: LeadNotificationInput): Promise<void> {
  try {
    await deps.notify(input);
  } catch (err) {
    console.error("[agent] notification failed:", err);
  }
}

// Never throws — a lead is never lost because the agent hiccuped. Any
// LLM/parse failure falls back to lead.status "reviewing" for a human to
// pick up; any unexpected error is swallowed after logging.
export async function runAgentForLead(leadId: string, deps: RunAgentDeps = defaultDeps): Promise<void> {
  try {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      include: { replies: { select: { id: true }, take: 1 } },
    });
    if (!lead) return;
    if (lead.replies.length > 0) return; // idempotency guard: already processed

    // Read once up front — used both to build the prompt sent to the LLM
    // (guidance/serviceIntros) and, later, the subject/signature on the
    // outbound send.
    const replySettings = await getReplySettings();

    let text: string | null = null;
    try {
      text = await deps.llm(
        buildAgentMessages(lead, {
          guidance: replySettings.agentGuidance,
          serviceIntros: replySettings.serviceIntros as Record<string, string>,
        }),
      );
    } catch (err) {
      console.error("[agent] llm call failed:", err);
      text = null;
    }

    const parsed = text ? parseAgentJson(text) : null;

    if (!parsed) {
      await prisma.lead.update({ where: { id: leadId }, data: { status: "reviewing" } });
      await logActivity({
        kind: "agent_parse_failed",
        summary: `agent could not produce a usable reply for lead ${lead.name} (${lead.id})`,
        refType: "lead",
        refId: lead.id,
        actor: "agent",
      });
      await notifySafely(deps, {
        lead,
        score: null,
        confidence: null,
        outcome: "agent_failed",
      });
      return;
    }

    await prisma.lead.update({ where: { id: leadId }, data: { score: parsed.score } });

    const settings = await getSettings();
    const { channel, autoSend } = classify({ source: lead.source, email: lead.email }, parsed.confidence, settings);

    // Created as "awaiting_approval" regardless of autoSend — a crash
    // between this create and the send below must never leave a row that
    // *looks* auto_sent but was never actually emailed (durable false
    // positive, sentAt null, idempotency guard skips it forever). Only a
    // confirmed successful send flips it to "auto_sent".
    const reply = await prisma.agentReply.create({
      data: {
        leadId: lead.id,
        channel,
        draftText: parsed.draftReply,
        confidence: parsed.confidence,
        model: process.env.LLM_MODEL ?? "unknown",
        state: "awaiting_approval",
      },
    });

    await notifySafely(deps, {
      lead,
      score: parsed.score,
      confidence: parsed.confidence,
      outcome: autoSend ? "auto_sending" : "awaiting_approval",
    });

    if (!autoSend) return;

    // The LLM call + parse above can take up to ~15s; re-read the lead's
    // status right before sending so a disqualify (or any other decision)
    // that happened in that window is respected instead of overwritten by
    // a send + status flip based on stale data.
    const current = await prisma.lead.findUnique({ where: { id: leadId }, select: { status: true } });
    if (!current || (current.status !== "new" && current.status !== "reviewing")) {
      await logActivity({
        kind: "reply_send_skipped",
        summary: `auto-send skipped for lead ${lead.name} (${lead.id}); status changed to ${current?.status ?? "unknown"} before send`,
        refType: "lead",
        refId: lead.id,
        actor: "agent",
      });
      return;
    }

    // autoSend is only ever true when classify() picked channel "email",
    // and classify() only picks "email" when lead.email is non-null — this
    // narrows the type rather than papering over it with a "" fallback.
    if (!lead.email) return;

    try {
      await deps.send({
        leadId: lead.id,
        to: lead.email,
        subject: replySettings.subject,
        body: parsed.draftReply,
        signature: replySettings.signature,
      });
      await prisma.agentReply.update({
        where: { id: reply.id },
        data: { state: "auto_sent", sentAt: new Date() },
      });
      await prisma.lead.update({ where: { id: leadId }, data: { status: "ai_replied" } });
      await logActivity({
        kind: "reply_auto_sent",
        summary: `auto-sent AI reply to lead ${lead.name} (${lead.id})`,
        refType: "lead",
        refId: lead.id,
        actor: "agent",
      });
    } catch (sendErr) {
      console.error("[agent] send failed:", sendErr);
      // Row is already awaiting_approval (never flipped) — nothing to undo.
      await logActivity({
        kind: "reply_send_failed",
        summary: `auto-send failed for lead ${lead.name} (${lead.id}); reply held for approval`,
        refType: "lead",
        refId: lead.id,
        actor: "agent",
      });
    }
  } catch (err) {
    console.error("[agent] runAgentForLead failed unexpectedly:", err);
  }
}
