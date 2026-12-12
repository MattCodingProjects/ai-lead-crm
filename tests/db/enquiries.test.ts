// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { hashToken } from "@/lib/integrations/auth";

// The route calls runAgentForLead(lead.id) with its default deps (no
// override — that's the endpoint contract), so we mock the three IO seams
// those default deps hit (the LLM call, the outbound mailer, and the
// admin notifier) rather than mocking runAgentForLead itself. This exercises
// the real createLead -> runAgentForLead -> re-read pipeline end to end,
// including the whatsapp-never-auto-sends rule, which is already covered at
// the unit level by classify.test.ts / agent-run.test.ts — here we just
// assert the endpoint passes `source` through untouched into that pipeline.
// Mocking the notifier isn't just symmetry with the LLM/mailer mocks — it's
// load-bearing: @prisma/client loads .env into process.env, so the moment a
// real NOTIFY_SMTP_PASS lands in a dev's .env, an unmocked default `notify`
// dep would open a real Gmail connection and send a real email here.
const llmMock = vi.fn(async () => JSON.stringify({ score: 88, confidence: 96, draftReply: "Thanks for reaching out — we'll follow up shortly." }));
const sendMock = vi.fn(async () => {});
const notifyMock = vi.fn(async () => {});

vi.mock("@/lib/agent/llm", () => ({ callLlm: (...args: unknown[]) => llmMock(...(args as [])) }));
vi.mock("@/lib/email/send", () => ({
  sendLeadReply: (...args: unknown[]) => sendMock(...(args as [])),
  LEAD_REPLY_SUBJECT: "Re: your enquiry — Greyline Group",
}));
vi.mock("@/lib/email/notify", () => ({
  sendLeadNotification: (...args: unknown[]) => notifyMock(...(args as [])),
}));

// The route defers runAgentForLead via next/server's after() so the ~15s
// LLM call runs after the response flushes. after() requires a real request
// scope (throws "called outside a request scope" otherwise), which calling
// the route handler directly in a test never has — so we stand in for it:
// register the callback instead of invoking it, and let each test decide
// when to run it via flushAfter(), mirroring the deferred-until-flush
// semantics of the real thing.
const { afterTasks } = vi.hoisted(() => ({ afterTasks: [] as Array<() => unknown> }));
vi.mock("next/server", () => ({
  after: (cb: () => unknown) => {
    afterTasks.push(cb);
  },
}));
async function flushAfter() {
  const tasks = afterTasks.splice(0, afterTasks.length);
  await Promise.all(tasks.map((t) => t()));
}

const { POST } = await import("@/app/api/enquiries/route");

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function makeToken(name: string) {
  const secret = `secret-${uniq(name)}`;
  await prisma.integrationToken.create({ data: { name, tokenHash: hashToken(secret) } });
  return secret;
}

function req(body: unknown, opts: { bearer?: string; ip?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.bearer !== undefined) headers.authorization = `Bearer ${opts.bearer}`;
  if (opts.ip) headers["cf-connecting-ip"] = opts.ip;
  return POST(
    new Request("http://test/api/enquiries", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/enquiries", () => {
  beforeEach(() => {
    llmMock.mockClear();
    sendMock.mockClear();
    notifyMock.mockClear();
    afterTasks.length = 0;
  });

  it("401s with no bearer token and writes no lead row", async () => {
    const name = uniq("No Bearer Co");
    const before = await prisma.lead.count({ where: { name } });
    const res = await req({ name, message: "hello", source: "website" }, { ip: uniq("ip") });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ error: "unauthorized" });
    const after = await prisma.lead.count({ where: { name } });
    expect(after).toBe(before);
    expect(llmMock).not.toHaveBeenCalled();
  });

  it("401s with a bad bearer token and writes no lead row", async () => {
    const name = uniq("Bad Bearer Co");
    const res = await req({ name, message: "hello", source: "website" }, { bearer: "not-a-real-token", ip: uniq("ip") });
    expect(res.status).toBe(401);
    const after = await prisma.lead.count({ where: { name } });
    expect(after).toBe(0);
  });

  it("400s on an invalid body (missing message) and writes no lead row", async () => {
    const tokenName = uniq("bad-body-token");
    const secret = await makeToken(tokenName);
    const name = uniq("Bad Body Co");
    const res = await req({ name, source: "website" }, { bearer: secret, ip: uniq("ip") });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("validation");
    expect(body.issues).toBeTruthy();
    const after = await prisma.lead.count({ where: { name } });
    expect(after).toBe(0);
  });

  it("400s on an invalid source enum value", async () => {
    const tokenName = uniq("bad-source-token");
    const secret = await makeToken(tokenName);
    const res = await req(
      { name: uniq("Bad Source Co"), message: "hi", source: "meta" },
      { bearer: secret, ip: uniq("ip") },
    );
    expect(res.status).toBe(400);
  });

  it("400s on a malformed email and writes no lead row", async () => {
    const tokenName = uniq("bad-email-token");
    const secret = await makeToken(tokenName);
    const name = uniq("Bad Email Co");
    const res = await req(
      { name, message: "hi", source: "website", email: "not-an-email" },
      { bearer: secret, ip: uniq("ip") },
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("validation");
    const after = await prisma.lead.count({ where: { name } });
    expect(after).toBe(0);
  });

  it("valid website enquiry: 201 with leadId + status, lead row + AgentReply exist, activity logged", async () => {
    const tokenName = uniq("website-token");
    const secret = await makeToken(tokenName);
    const name = uniq("Harbourview Accounting");
    const res = await req(
      {
        name,
        message: "We're a 14-person accounting firm and need managed IT support. What would this cost?",
        source: "website",
        email: "nadia@harbourview.example",
        company: "Harbourview Accounting",
        teamSize: "14",
      },
      { bearer: secret, ip: uniq("ip") },
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.leadId).toBeTruthy();
    // Response returns before the agent runs — status is the pre-agent
    // default, not the agent's classification.
    expect(body.status).toBe("new");

    // Agent run is deferred via after(); it hasn't happened yet.
    expect(llmMock).not.toHaveBeenCalled();
    let lead = await prisma.lead.findUnique({ where: { id: body.leadId } });
    expect(lead).toMatchObject({ name, source: "website" });
    expect(lead?.score).toBeNull();

    const activity = await prisma.activityLog.findFirst({ where: { refId: body.leadId, kind: "lead_created" } });
    expect(activity).toMatchObject({
      kind: "lead_created",
      refType: "lead",
      refId: body.leadId,
      actor: `integration:${tokenName}`,
    });

    await flushAfter();

    expect(llmMock).toHaveBeenCalledTimes(1);
    lead = await prisma.lead.findUnique({ where: { id: body.leadId } });
    expect(lead?.score).toBe(88);

    const reply = await prisma.agentReply.findFirst({ where: { leadId: body.leadId } });
    expect(reply).toBeTruthy();
    expect(reply?.channel).toBe("email");
  });

  it("whatsapp source: endpoint passes source through, reply lands whatsapp/awaiting_approval even at high confidence", async () => {
    const tokenName = uniq("whatsapp-token");
    const secret = await makeToken(tokenName);
    const name = uniq("Kriel Logistics");
    const res = await req(
      {
        name,
        message: "Need a quote for ~30 users, warehouse + office.",
        source: "whatsapp",
        phone: "+27827710034",
      },
      { bearer: secret, ip: uniq("ip") },
    );

    expect(res.status).toBe(201);
    const body = await res.json();

    await flushAfter();

    const lead = await prisma.lead.findUnique({ where: { id: body.leadId } });
    expect(lead?.source).toBe("whatsapp");
    expect(lead?.status).not.toBe("ai_replied"); // whatsapp never auto-sends

    const reply = await prisma.agentReply.findFirst({ where: { leadId: body.leadId } });
    expect(reply).toMatchObject({ channel: "whatsapp", state: "awaiting_approval" });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("revoked token is rejected", async () => {
    const tokenName = uniq("revoked-token");
    const secret = await makeToken(tokenName);
    await prisma.integrationToken.update({ where: { name: tokenName }, data: { revokedAt: new Date() } });
    const res = await req(
      { name: uniq("Revoked Co"), message: "hi", source: "website" },
      { bearer: secret, ip: uniq("ip") },
    );
    expect(res.status).toBe(401);
  });

  it("accepts source google and persists campaign + gclid", async () => {
    const tokenName = uniq("google-form");
    const secret = await makeToken(tokenName);
    const res = await req(
      {
        name: "Google Search Lead",
        message: "We need managed IT support for our Cape Town office.",
        source: "google",
        email: "lead@example.co.za",
        campaign: "greyline-search-cape-town",
        gclid: "Cj0KCQjw-google-click-id",
      },
      { bearer: secret, ip: uniq("ip") },
    );
    expect(res.status).toBe(201);
    const body = await res.json();

    const lead = await prisma.lead.findUnique({ where: { id: body.leadId } });
    expect(lead?.source).toBe("google");
    expect(lead?.campaign).toBe("greyline-search-cape-town");
    expect(lead?.gclid).toBe("Cj0KCQjw-google-click-id");
  });

  it("a google lead without gclid stores null", async () => {
    const tokenName = uniq("google-form-no-gclid");
    const secret = await makeToken(tokenName);
    const res = await req(
      {
        name: "Google Lead No Gclid",
        message: "Enquiry from a google-tagged visit without a click id.",
        source: "google",
      },
      { bearer: secret, ip: uniq("ip") },
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    const lead = await prisma.lead.findUnique({ where: { id: body.leadId } });
    expect(lead?.gclid).toBeNull();
  });

  it("rejects a gclid longer than 255 chars", async () => {
    const tokenName = uniq("google-form-long-gclid");
    const secret = await makeToken(tokenName);
    const res = await req(
      {
        name: "Overlong Gclid",
        message: "This should fail validation.",
        source: "google",
        gclid: "x".repeat(256),
      },
      { bearer: secret, ip: uniq("ip") },
    );
    expect(res.status).toBe(400);
  });

  it("still rejects sources outside website/whatsapp/google", async () => {
    const tokenName = uniq("google-form-referral");
    const secret = await makeToken(tokenName);
    const res = await req(
      {
        name: "Bad Source",
        message: "Referral is staff-entered, not a caller source.",
        source: "referral",
      },
      { bearer: secret, ip: uniq("ip") },
    );
    expect(res.status).toBe(400);
  });
});
