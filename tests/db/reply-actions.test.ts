// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { createLead, qualifyLead } from "@/lib/repos/leads";
import { PATCH } from "@/app/api/replies/[id]/route";
import { sendLeadReply, LEAD_REPLY_SUBJECT } from "@/lib/email/send";

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "u1", email: "test@greyline.test", name: "Test User" } })),
}));

vi.mock("@/lib/email/send", () => ({
  sendLeadReply: vi.fn(),
  LEAD_REPLY_SUBJECT: "Re: your enquiry — Greyline Group",
}));

const sendMock = vi.mocked(sendLeadReply);

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// The ReplySettings row is a singleton shared across the whole test:db
// suite; other files mutate it and don't restore it. approveReply now reads
// it for subject/signature, so reset it to the known schema defaults before
// every test here — this file's assertions against LEAD_REPLY_SUBJECT
// shouldn't depend on suite run order.
async function resetReplySettingsToDefaults() {
  await prisma.replySettings.upsert({
    where: { id: "reply-settings" },
    update: {
      signature: "Greyline Group · Managed IT, Cape Town · example.com",
      subject: LEAD_REPLY_SUBJECT,
      agentGuidance: "",
      serviceIntros: {},
    },
    create: { id: "reply-settings" },
  });
}

async function makeReply(
  overrides: {
    channel?: "email" | "whatsapp";
    email?: string | null;
    source?: "meta" | "website" | "whatsapp" | "referral";
  } = {},
) {
  const lead = await createLead({
    name: uniq("Reply Co"),
    email: overrides.email ?? "leads@replyco.example",
    message: "Need managed IT support for our office.",
    source: overrides.source ?? "meta",
  });
  const reply = await prisma.agentReply.create({
    data: {
      leadId: lead.id,
      channel: overrides.channel ?? "email",
      draftText: "Thanks for reaching out — we'll follow up shortly.",
      confidence: 80,
      model: "test-model",
      state: "awaiting_approval",
    },
  });
  return { lead, reply };
}

function patch(id: string, body: unknown) {
  return PATCH(
    new Request(`http://test/api/replies/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

describe("PATCH /api/replies/[id]", () => {
  beforeEach(async () => {
    sendMock.mockReset();
    sendMock.mockResolvedValue(undefined);
    await resetReplySettingsToDefaults();
  });

  it("approve (email) sends via the mocked sender and marks approved + lead ai_replied", async () => {
    const { lead, reply } = await makeReply({ channel: "email", email: "priya@naidoo.example" });

    const res = await patch(reply.id, { action: "approve" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.state).toBe("approved");
    expect(body.sentAt).toBeTruthy();
    expect(body.manualSend).toBe(false);

    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: "priya@naidoo.example", body: reply.draftText, subject: LEAD_REPLY_SUBJECT }),
    );

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("ai_replied");

    const activity = await prisma.activityLog.findFirst({ where: { refId: lead.id, kind: "reply_approved" } });
    expect(activity).toMatchObject({ actor: "test@greyline.test" });
  });

  it("approve with edited text stores finalText and state edited", async () => {
    const { reply } = await makeReply({ channel: "email" });

    const res = await patch(reply.id, { action: "approve", text: "A different, hand-edited reply." });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.state).toBe("edited");
    expect(body.finalText).toBe("A different, hand-edited reply.");

    expect(sendMock).toHaveBeenCalledWith(expect.objectContaining({ body: "A different, hand-edited reply." }));
  });

  it("approve with text identical to the draft is treated as unedited (state approved, no finalText)", async () => {
    const { reply } = await makeReply({ channel: "email" });

    const res = await patch(reply.id, { action: "approve", text: reply.draftText });
    const body = await res.json();
    expect(body.state).toBe("approved");
    expect(body.finalText).toBeNull();
  });

  it("approve (whatsapp) never transmits — records the operator decision and returns manualSend + text", async () => {
    const { lead, reply } = await makeReply({ channel: "whatsapp", source: "whatsapp" });

    const res = await patch(reply.id, { action: "approve" });
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(sendMock).not.toHaveBeenCalled();
    expect(body.manualSend).toBe(true);
    expect(body.text).toBe(reply.draftText);
    expect(body.state).toBe("approved");
    expect(body.sentAt).toBeTruthy();

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("ai_replied");
  });

  it("sender throwing on an email-channel approve returns 502 and leaves the reply/lead unchanged", async () => {
    sendMock.mockRejectedValueOnce(new Error("smtp down"));
    const { lead, reply } = await makeReply({ channel: "email" });

    const res = await patch(reply.id, { action: "approve" });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "send_failed" });

    const dbReply = await prisma.agentReply.findUnique({ where: { id: reply.id } });
    expect(dbReply?.state).toBe("awaiting_approval");
    expect(dbReply?.sentAt).toBeFalsy();

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).not.toBe("ai_replied");
  });

  it("reject marks the reply rejected and the lead reviewing, without sending", async () => {
    const { lead, reply } = await makeReply({ channel: "email" });

    const res = await patch(reply.id, { action: "reject" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.state).toBe("rejected");
    expect(sendMock).not.toHaveBeenCalled();

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("reviewing");

    const activity = await prisma.activityLog.findFirst({ where: { refId: lead.id, kind: "reply_rejected" } });
    expect(activity).toMatchObject({ actor: "test@greyline.test" });
  });

  it("404s for an unknown reply id", async () => {
    const res = await patch(uniq("nonexistent-id"), { action: "approve" });
    expect(res.status).toBe(404);
  });

  it("400s on an invalid action", async () => {
    const { reply } = await makeReply({ channel: "email" });
    const res = await patch(reply.id, { action: "not-a-real-action" });
    expect(res.status).toBe(400);
  });

  it("400s on empty/whitespace-only edit text", async () => {
    const { reply } = await makeReply({ channel: "email" });
    const res = await patch(reply.id, { action: "approve", text: "   " });
    expect(res.status).toBe(400);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("double-approve: a second approve on an already-decided reply is rejected — sender called exactly once", async () => {
    const { reply } = await makeReply({ channel: "email" });

    const first = await patch(reply.id, { action: "approve" });
    expect(first.status).toBe(200);

    const second = await patch(reply.id, { action: "approve" });
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: "already_decided" });

    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it("reject on an already-sent (auto_sent) reply is rejected — lead status and reply state unchanged", async () => {
    const { lead, reply } = await makeReply({ channel: "email" });
    await prisma.agentReply.update({ where: { id: reply.id }, data: { state: "auto_sent", sentAt: new Date() } });
    await prisma.lead.update({ where: { id: lead.id }, data: { status: "ai_replied" } });

    const res = await patch(reply.id, { action: "reject" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "already_decided" });

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("ai_replied");

    const dbReply = await prisma.agentReply.findUnique({ where: { id: reply.id } });
    expect(dbReply?.state).toBe("auto_sent");
  });

  // Final-review FIX 1: reply actions must not overwrite decided lead
  // statuses.
  it("reject on a qualified lead's stale pending reply leaves status qualified — re-qualify returns the same clientId, no duplicate Client", async () => {
    const { lead, reply } = await makeReply({ channel: "email" });

    const first = await qualifyLead(lead.id);
    expect(first?.clientId).toBeTruthy();

    const clientCountBefore = await prisma.client.count();

    const res = await patch(reply.id, { action: "reject" });
    expect(res.status).toBe(200);
    expect(sendMock).not.toHaveBeenCalled();

    const leadAfterReject = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(leadAfterReject?.status).toBe("qualified");
    expect(leadAfterReject?.clientId).toBe(first?.clientId);

    const second = await qualifyLead(lead.id);
    expect(second?.clientId).toBe(first?.clientId);

    const clientCountAfter = await prisma.client.count();
    expect(clientCountAfter).toBe(clientCountBefore);
  });

  it("approve on a disqualified lead's stale pending reply is a 409 lead_disqualified — sender not called, status unchanged", async () => {
    const { lead, reply } = await makeReply({ channel: "email" });
    await prisma.lead.update({ where: { id: lead.id }, data: { status: "disqualified" } });

    const res = await patch(reply.id, { action: "approve" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "lead_disqualified" });
    expect(sendMock).not.toHaveBeenCalled();

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("disqualified");

    const dbReply = await prisma.agentReply.findUnique({ where: { id: reply.id } });
    expect(dbReply?.state).toBe("awaiting_approval");
  });

  it("approve on an already-qualified lead still sends (operator call) but does not flip status back to ai_replied", async () => {
    const { lead, reply } = await makeReply({ channel: "email", email: "priya@naidoo.example" });
    const qualified = await qualifyLead(lead.id);

    const res = await patch(reply.id, { action: "approve" });
    expect(res.status).toBe(200);
    expect(sendMock).toHaveBeenCalledTimes(1);

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("qualified");
    expect(updatedLead?.clientId).toBe(qualified?.clientId);
  });

  it("mark_sent_externally records the external send — nothing transmitted, state sent_externally, lead ai_replied", async () => {
    const { lead, reply } = await makeReply({ channel: "email" });

    const res = await patch(reply.id, { action: "mark_sent_externally" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.state).toBe("sent_externally");
    expect(body.sentAt).toBeTruthy();
    expect(body.finalText).toBeNull();
    expect(sendMock).not.toHaveBeenCalled();

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("ai_replied");

    const activity = await prisma.activityLog.findFirst({ where: { refId: lead.id, kind: "reply_sent_externally" } });
    expect(activity).toMatchObject({ actor: "test@greyline.test" });
  });

  it("second mark_sent_externally on the same reply is a 409 already_decided", async () => {
    const { reply } = await makeReply({ channel: "email" });

    const first = await patch(reply.id, { action: "mark_sent_externally" });
    expect(first.status).toBe(200);

    const second = await patch(reply.id, { action: "mark_sent_externally" });
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: "already_decided" });
  });

  it("mark_sent_externally on a qualified lead's stale reply leaves status qualified", async () => {
    const { lead, reply } = await makeReply({ channel: "email" });
    const qualified = await qualifyLead(lead.id);

    const res = await patch(reply.id, { action: "mark_sent_externally" });
    expect(res.status).toBe(200);

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("qualified");
    expect(updatedLead?.clientId).toBe(qualified?.clientId);
  });
});
