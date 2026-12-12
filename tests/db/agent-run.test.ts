// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { createLead } from "@/lib/repos/leads";
import { runAgentForLead } from "@/lib/agent/run";
import { updateReplySettings } from "@/lib/agent/reply-settings";

const DEFAULT_SIGNATURE = "Greyline Group · Managed IT, Cape Town · example.com";
const DEFAULT_SUBJECT = "Re: your enquiry — Greyline Group";

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function fakeLlm(payload: object) {
  return vi.fn(async () => JSON.stringify(payload));
}

// The ReplySettings row is a singleton shared across the whole test:db
// suite (other files, e.g. reply-settings.test.ts, deliberately mutate it
// and don't restore it). Reset it to the known schema defaults before every
// test here so this file's assertions about default subject/signature
// don't depend on suite run order.
async function resetReplySettingsToDefaults() {
  await prisma.replySettings.upsert({
    where: { id: "reply-settings" },
    update: { signature: DEFAULT_SIGNATURE, subject: DEFAULT_SUBJECT, agentGuidance: "", serviceIntros: {} },
    create: { id: "reply-settings" },
  });
}

describe("runAgentForLead", () => {
  beforeEach(async () => {
    await resetReplySettingsToDefaults();
  });


  it("email-channel auto-send happy path: reply auto_sent + sentAt, lead ai_replied, score saved", async () => {
    const name = uniq("Auto Send Co");
    const lead = await createLead({
      name,
      email: "leads@autosend.example",
      message: "We need managed IT support for 20 staff.",
      source: "meta",
    });

    const send = vi.fn(async () => {});
    const notify = vi.fn(async () => {});
    await runAgentForLead(lead.id, {
      llm: fakeLlm({ score: 78, confidence: 95, draftReply: "Thanks for reaching out — we'll follow up shortly." }),
      send,
      notify,
    });

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.score).toBe(78);
    expect(updatedLead?.status).toBe("ai_replied");

    const reply = await prisma.agentReply.findFirst({ where: { leadId: lead.id } });
    expect(reply).toMatchObject({ channel: "email", state: "auto_sent", confidence: 95 });
    expect(reply?.sentAt).toBeTruthy();
    expect(send).toHaveBeenCalledTimes(1);
    // Default ReplySettings row -> default subject/signature flow through unchanged.
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ subject: DEFAULT_SUBJECT, signature: DEFAULT_SIGNATURE }),
    );
    // Notify must fire on the auto-send path with outcome "auto_sending" — it
    // is the call site that proves Matt gets emailed when the agent auto-sends.
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ outcome: "auto_sending" }));
  });

  it("auto-send uses a customised ReplySettings row's subject and signature", async () => {
    const name = uniq("Custom Settings Co");
    const lead = await createLead({
      name,
      email: "leads@customsettings.example",
      message: "We need managed IT support for 25 staff.",
      source: "meta",
    });

    const customSubject = uniq("Custom subject");
    const customSignature = uniq("Custom signature");
    await updateReplySettings({ subject: customSubject, signature: customSignature });

    const send = vi.fn(async () => {});
    await runAgentForLead(lead.id, {
      llm: fakeLlm({ score: 82, confidence: 95, draftReply: "Thanks — we'll follow up shortly." }),
      send,
      notify: async () => {},
    });

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ subject: customSubject, signature: customSignature }),
    );
  });

  it("auto-send passes the configured agentGuidance/serviceIntros into the prompt sent to the LLM", async () => {
    const name = uniq("Guidance Co");
    const lead = await createLead({
      name,
      email: "leads@guidanceco.example",
      message: "We need managed IT support for 12 staff.",
      source: "meta",
    });

    await updateReplySettings({
      agentGuidance: "Always mention our 24/7 WhatsApp helpdesk.",
      serviceIntros: { helpdesk: "Ask about our WhatsApp helpdesk." },
    });

    const llm = vi.fn(async (_messages: { role: string; content: string }[]) =>
      JSON.stringify({ score: 80, confidence: 95, draftReply: "Thanks — we'll follow up shortly." }),
    );
    const send = vi.fn(async () => {});
    await runAgentForLead(lead.id, { llm, send, notify: async () => {} });

    expect(llm).toHaveBeenCalledTimes(1);
    const [messages] = llm.mock.calls[0];
    const system = messages.find((m) => m.role === "system");
    expect(system?.content).toContain("Always mention our 24/7 WhatsApp helpdesk.");
    expect(system?.content).toContain("Ask about our WhatsApp helpdesk.");
  });

  it("low confidence: reply awaiting_approval, lead stays new", async () => {
    const name = uniq("Low Confidence Co");
    const lead = await createLead({
      name,
      email: "leads@lowconf.example",
      message: "Just browsing, what do you offer?",
      source: "meta",
    });

    const send = vi.fn(async () => {});
    const notify = vi.fn(async () => {});
    await runAgentForLead(lead.id, {
      llm: fakeLlm({ score: 40, confidence: 50, draftReply: "Thanks for getting in touch." }),
      send,
      notify,
    });

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("new");
    expect(updatedLead?.score).toBe(40);

    const reply = await prisma.agentReply.findFirst({ where: { leadId: lead.id } });
    expect(reply).toMatchObject({ channel: "email", state: "awaiting_approval" });
    expect(send).not.toHaveBeenCalled();
    // Below-threshold leads are the common case in production (agent
    // threshold is 99) — notify must fire on the queued/awaiting_approval
    // path or Matt silently stops hearing about almost every real lead.
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ outcome: "awaiting_approval" }));
  });

  it("whatsapp source: awaiting_approval even at confidence 99 (never auto-sent)", async () => {
    const name = uniq("Whatsapp Co");
    const lead = await createLead({
      name,
      email: "leads@whatsappco.example",
      message: "Hi, interested in your helpdesk.",
      source: "whatsapp",
    });

    const send = vi.fn(async () => {});
    await runAgentForLead(lead.id, {
      llm: fakeLlm({ score: 90, confidence: 99, draftReply: "Thanks for your message, we'll be in touch." }),
      send,
      notify: async () => {},
    });

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("new");

    const reply = await prisma.agentReply.findFirst({ where: { leadId: lead.id } });
    expect(reply).toMatchObject({ channel: "whatsapp", state: "awaiting_approval" });
    expect(send).not.toHaveBeenCalled();
  });

  it("garbage LLM output: no reply row, lead set to reviewing, never throws", async () => {
    const name = uniq("Garbage Co");
    const lead = await createLead({
      name,
      email: "leads@garbageco.example",
      message: "Tell me about your services.",
      source: "website",
    });

    const send = vi.fn(async () => {});
    const llm = vi.fn(async () => "not json at all, the model went off the rails");
    const notify = vi.fn(async () => {});

    await expect(
      runAgentForLead(lead.id, { llm, send, notify }),
    ).resolves.toBeUndefined();

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("reviewing");

    const replyCount = await prisma.agentReply.count({ where: { leadId: lead.id } });
    expect(replyCount).toBe(0);

    const activity = await prisma.activityLog.findFirst({
      where: { refId: lead.id, kind: "agent_parse_failed" },
    });
    expect(activity).toBeTruthy();

    // Notify must fire on the parse-failure path with outcome "agent_failed"
    // and score null — this is the signal that gets a human to pick up a
    // lead the agent couldn't draft a reply for.
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ outcome: "agent_failed", score: null }));
  });

  it("send failure: reply ends awaiting_approval, lead not ai_replied, never throws", async () => {
    const name = uniq("Send Fails Co");
    const lead = await createLead({
      name,
      email: "leads@sendfails.example",
      message: "Need urgent support for 30 users.",
      source: "meta",
    });

    const send = vi.fn(async () => {
      throw new Error("smtp down");
    });

    await expect(
      runAgentForLead(lead.id, {
        llm: fakeLlm({ score: 85, confidence: 95, draftReply: "Thanks — we'll be in touch shortly." }),
        send,
        notify: async () => {},
      }),
    ).resolves.toBeUndefined();

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).not.toBe("ai_replied");

    const reply = await prisma.agentReply.findFirst({ where: { leadId: lead.id } });
    expect(reply).toMatchObject({ channel: "email", state: "awaiting_approval" });
    expect(reply?.sentAt).toBeFalsy();

    const activity = await prisma.activityLog.findFirst({
      where: { refId: lead.id, kind: "reply_send_failed" },
    });
    expect(activity).toBeTruthy();
  });

  it("crash-safety: reply row stays awaiting_approval for the full duration of the send (T10 review fix)", async () => {
    const name = uniq("Crash Safety Co");
    const lead = await createLead({
      name,
      email: "leads@crashsafety.example",
      message: "Need urgent support for 15 staff.",
      source: "meta",
    });

    // Inspects the DB mid-send, before send resolves — a crash right here
    // must not leave a false auto_sent (see run.ts comment on the create).
    const send = vi.fn(async () => {
      const midSendReply = await prisma.agentReply.findFirst({ where: { leadId: lead.id } });
      expect(midSendReply?.state).toBe("awaiting_approval");
      expect(midSendReply?.sentAt).toBeFalsy();
    });

    await runAgentForLead(lead.id, {
      llm: fakeLlm({ score: 88, confidence: 96, draftReply: "Thanks — we'll follow up shortly." }),
      send,
      notify: async () => {},
    });

    expect(send).toHaveBeenCalledTimes(1);
    const reply = await prisma.agentReply.findFirst({ where: { leadId: lead.id } });
    expect(reply).toMatchObject({ state: "auto_sent" });
    expect(reply?.sentAt).toBeTruthy();
  });

  it("skips leads that already have a reply (idempotency guard)", async () => {
    const name = uniq("Already Replied Co");
    const lead = await createLead({
      name,
      email: "leads@already.example",
      message: "Hello.",
      source: "meta",
    });
    await prisma.agentReply.create({
      data: {
        leadId: lead.id,
        channel: "email",
        draftText: "existing draft",
        confidence: 90,
        model: "test-model",
        state: "awaiting_approval",
      },
    });

    const llm = vi.fn(async () => JSON.stringify({ score: 99, confidence: 99, draftReply: "new draft" }));
    const send = vi.fn(async () => {});
    const notify = vi.fn(async () => {});
    await runAgentForLead(lead.id, { llm, send, notify });

    expect(llm).not.toHaveBeenCalled();
    const replyCount = await prisma.agentReply.count({ where: { leadId: lead.id } });
    expect(replyCount).toBe(1);
    // The idempotency guard must short-circuit before any notify — a
    // redelivered Meta webhook must never re-email Matt.
    expect(notify).not.toHaveBeenCalled();
  });

  // Final-review FIX 1 (agent/run.ts half): the lead's status is re-read
  // immediately before the auto-send + status flip, so a disqualify that
  // happens during the LLM/parse phase (the ~15s window before that point)
  // is respected. This drives the disqualify from inside the `llm` mock —
  // before the reply row is even created — which lands before the recheck
  // read exactly like a disqualify arriving mid-send would; interleaving a
  // real mid-send mutation is awkward since `deps.send` only runs after the
  // recheck has already passed, so this covers the same guard pragmatically.
  it("recheck before send: lead disqualified during the llm/parse phase skips auto-send and the status flip", async () => {
    const name = uniq("Recheck Disqualify Co");
    const lead = await createLead({
      name,
      email: "leads@recheckdisqualify.example",
      message: "Need urgent support for 10 users.",
      source: "meta",
    });

    const send = vi.fn(async () => {});
    const llm = vi.fn(async () => {
      // Simulate an operator disqualifying the lead by hand while the LLM
      // call is in flight.
      await prisma.lead.update({ where: { id: lead.id }, data: { status: "disqualified" } });
      return JSON.stringify({ score: 90, confidence: 96, draftReply: "Thanks — we'll be in touch shortly." });
    });

    await runAgentForLead(lead.id, { llm, send, notify: async () => {} });

    expect(send).not.toHaveBeenCalled();

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("disqualified");

    const reply = await prisma.agentReply.findFirst({ where: { leadId: lead.id } });
    expect(reply).toMatchObject({ channel: "email", state: "awaiting_approval" });
    expect(reply?.sentAt).toBeFalsy();

    const activity = await prisma.activityLog.findFirst({
      where: { refId: lead.id, kind: "reply_send_skipped" },
    });
    expect(activity).toBeTruthy();
  });
});
