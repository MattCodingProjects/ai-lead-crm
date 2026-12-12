import { prisma } from "@/lib/db";
import type { AgentReply } from "@prisma/client";
import { sendLeadReply } from "@/lib/email/send";
import { getReplySettings } from "@/lib/agent/reply-settings";

export type ApproveResult =
  | { ok: true; reply: AgentReply; manualSend: boolean; text: string }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "already_decided" }
  | { ok: false; reason: "lead_disqualified" }
  | { ok: false; reason: "send_failed" };

// A lead's status is only ever overwritten by a reply decision while it's
// still sitting in the pre-decision part of the pipeline. Once staff have
// moved it on (qualified/quoted) or off (disqualified), deciding a stale
// draft must not silently undo that call — see qualifyLead's idempotency
// (keys off status === "qualified") and the disqualify flow.
const PRE_DECISION_STATUSES = new Set(["new", "reviewing", "ai_replied"]);

// Approve = the human accepting (optionally editing) the AI draft.
// Email-channel replies actually transmit here; whatsapp-channel replies
// never transmit (the CRM has no WhatsApp send capability) — approving one
// just records the operator's decision and hands back the final text so the
// UI can offer a copy-for-operator flow (spec §7).
//
// The state check below is the real boundary, not the drawer's UI gating:
// a reply that's already been decided (approved/edited/rejected/auto_sent)
// must reject a second PATCH outright, or a duplicate outbound email goes
// out (or a decided reply gets silently re-decided).
export async function approveReply(id: string, text?: string): Promise<ApproveResult> {
  const reply = await prisma.agentReply.findUnique({ where: { id }, include: { lead: true } });
  if (!reply) return { ok: false, reason: "not_found" };
  if (reply.state !== "awaiting_approval") return { ok: false, reason: "already_decided" };

  // A disqualified lead must never receive an outbound reply, even from a
  // pending draft created before the disqualification — sending it now
  // would be sending marketing/support content to someone staff already
  // decided not to pursue.
  if (reply.lead.status === "disqualified") return { ok: false, reason: "lead_disqualified" };

  const edited = text !== undefined && text !== reply.draftText;
  const finalText = edited ? text : null;
  const sendText = finalText ?? reply.draftText;
  const nextState = edited ? "edited" : "approved";

  // For a lead already qualified/quoted, an operator may legitimately still
  // approve a reply (the send itself is fine) — but that must not flip the
  // lead's status back to "ai_replied" and erase the further-along state.
  const statusUpdate = PRE_DECISION_STATUSES.has(reply.lead.status) ? { status: "ai_replied" as const } : null;

  if (reply.channel === "whatsapp") {
    const updated = await prisma.agentReply.update({
      where: { id },
      data: { state: nextState, finalText, sentAt: new Date() },
    });
    if (statusUpdate) await prisma.lead.update({ where: { id: reply.leadId }, data: statusUpdate });
    return { ok: true, reply: updated, manualSend: true, text: sendText };
  }

  try {
    const replySettings = await getReplySettings();
    await sendLeadReply({
      leadId: reply.leadId,
      to: reply.lead.email ?? "",
      subject: replySettings.subject,
      body: sendText,
      signature: replySettings.signature,
    });
  } catch (err) {
    console.error("[replies] approve send failed:", err);
    return { ok: false, reason: "send_failed" };
  }

  const updated = await prisma.agentReply.update({
    where: { id },
    data: { state: nextState, finalText, sentAt: new Date() },
  });
  if (statusUpdate) await prisma.lead.update({ where: { id: reply.leadId }, data: statusUpdate });
  return { ok: true, reply: updated, manualSend: false, text: sendText };
}

export type RejectResult =
  | { ok: true; reply: AgentReply }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "already_decided" };

export async function rejectReply(id: string): Promise<RejectResult> {
  const reply = await prisma.agentReply.findUnique({ where: { id }, include: { lead: true } });
  if (!reply) return { ok: false, reason: "not_found" };
  if (reply.state !== "awaiting_approval") return { ok: false, reason: "already_decided" };

  const updated = await prisma.agentReply.update({ where: { id }, data: { state: "rejected" } });
  // Same guard as approveReply: rejecting a stale draft on a lead that's
  // moved past the pre-decision states must not overwrite that status (e.g.
  // qualified -> reviewing would make a later re-qualify mint a duplicate
  // Client, since qualifyLead's idempotency requires status === "qualified").
  if (PRE_DECISION_STATUSES.has(reply.lead.status)) {
    await prisma.lead.update({ where: { id: reply.leadId }, data: { status: "reviewing" } });
  }
  return { ok: true, reply: updated };
}

export type MarkRepliedExternallyResult =
  | { ok: true; reply: AgentReply }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "already_decided" };

// Records that a human replied to this lead outside the CRM (their own mail
// client). Nothing is transmitted. finalText stays null — the CRM does not
// know what was actually sent — and sentAt records when the CRM learned of
// the send, not when it happened. Unlike approve there is no disqualified
// guard: we are recording history, not acting on the lead.
export async function markRepliedExternally(id: string): Promise<MarkRepliedExternallyResult> {
  const reply = await prisma.agentReply.findUnique({ where: { id }, include: { lead: true } });
  if (!reply) return { ok: false, reason: "not_found" };
  if (reply.state !== "awaiting_approval") return { ok: false, reason: "already_decided" };

  const updated = await prisma.agentReply.update({
    where: { id },
    data: { state: "sent_externally", sentAt: new Date() },
  });
  if (PRE_DECISION_STATUSES.has(reply.lead.status)) {
    await prisma.lead.update({ where: { id: reply.leadId }, data: { status: "ai_replied" } });
  }
  return { ok: true, reply: updated };
}
