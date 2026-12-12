// @vitest-environment node
import { createHmac } from "crypto";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { prisma } from "@/lib/db";
import { ingestMetaLead, type MetaLeadgen } from "@/lib/integrations/meta";
import { runAgentForLead } from "@/lib/agent/run";

// Same mocking approach as tests/db/enquiries.test.ts: mock the three IO
// seams runAgentForLead's default deps hit (LLM call, outbound mailer, and
// the admin notifier) rather than mocking runAgentForLead itself, so the
// real ingest -> createLead -> runAgentForLead pipeline is exercised end to
// end. Mocking the notifier isn't just symmetry with the LLM/mailer mocks —
// it's load-bearing: @prisma/client loads .env into process.env, so the
// moment a real NOTIFY_SMTP_PASS lands in a dev's .env, an unmocked default
// `notify` dep would open a real Gmail connection and send a real email here.
const llmMock = vi.fn(async () => JSON.stringify({ score: 72, confidence: 60, draftReply: "Thanks for your interest — we'll be in touch shortly." }));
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

// The webhook route defers runAgentForLead via next/server's after() (see
// tests/db/enquiries.test.ts for the same pattern). ingestMetaLead/
// ingestMetaLeadgen no longer run the agent themselves — callers (the
// webhook route, the poller) decide when. Here we stand in for after():
// register the callback instead of invoking it, and flush explicitly so
// each test controls when the deferred agent run happens.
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

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// Fake Meta Graph API: registered fixtures are served keyed off the
// leadgen id embedded in the request URL. No live Graph calls in tests.
const fixtures = new Map<string, MetaLeadgen>();

function registerFixture(leadgen: MetaLeadgen) {
  fixtures.set(leadgen.id, leadgen);
}

const fetchMock = vi.fn(async (input: string | URL) => {
  const url = typeof input === "string" ? input : input.toString();
  const m = /\/v21\.0\/([^/?]+)\?/.exec(url);
  const leadgenId = m?.[1];
  const fixture = leadgenId ? fixtures.get(leadgenId) : undefined;
  if (!fixture) {
    return new Response(JSON.stringify({ error: { message: "not found" } }), { status: 404 });
  }
  return new Response(JSON.stringify(fixture), { status: 200 });
});

vi.stubGlobal("fetch", fetchMock);

beforeEach(() => {
  llmMock.mockClear();
  sendMock.mockClear();
  notifyMock.mockClear();
  fetchMock.mockClear();
  fixtures.clear();
  afterTasks.length = 0;
  vi.stubEnv("META_PAGE_ACCESS_TOKEN", "test-page-token");
  vi.stubEnv("META_APP_SECRET", "test-app-secret");
  vi.stubEnv("META_VERIFY_TOKEN", "test-verify-token");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("ingestMetaLead", () => {
  it("creates exactly one Lead across two ingests of the same leadgen id; second call reports created:false; agent runs once", async () => {
    const leadgenId = uniq("leadgen");
    const name = uniq("Meta Test Lead");
    registerFixture({
      id: leadgenId,
      created_time: "2026-07-13T10:00:00+0000",
      campaign_name: "Q3 Push",
      field_data: [
        { name: "full_name", values: [name] },
        { name: "email", values: [`${leadgenId}@example.com`] },
      ],
    });

    const first = await ingestMetaLead(leadgenId);
    expect(first.created).toBe(true);

    // ingestMetaLead/ingestMetaLeadgen no longer run the agent themselves —
    // that's now the caller's job (the webhook route defers it via
    // after(), the poller awaits it inline). Drive it here the way the
    // poller does, since this test calls the lib function directly.
    expect(llmMock).not.toHaveBeenCalled();
    await runAgentForLead(first.leadId);

    const second = await ingestMetaLead(leadgenId);
    expect(second.created).toBe(false);
    expect(second.leadId).toBe(first.leadId);

    const rows = await prisma.lead.findMany({ where: { metaLeadgenId: leadgenId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name, source: "meta", campaign: "Q3 Push" });

    // A re-delivery (created:false) must not trigger a second agent run.
    expect(llmMock).toHaveBeenCalledTimes(1);

    const activity = await prisma.activityLog.findFirst({ where: { refId: first.leadId, kind: "lead_created" } });
    expect(activity).toMatchObject({ actor: "integration:meta" });
  });

  it("propagates a Graph API fetch failure as a thrown error", async () => {
    await expect(ingestMetaLead(uniq("unregistered-leadgen"))).rejects.toThrow();
  });

  // The enquiries/lead/client Zod schemas (Task 10) now reject a malformed
  // email at the API layer, but ingestMetaLead never runs those schemas —
  // it maps straight to createLead. A Meta instant form answer this odd
  // (or missing entirely) must still create the lead rather than be dropped.
  it("ingests a lead with a malformed email untouched — Meta path bypasses the enquiry/lead Zod schemas", async () => {
    const leadgenId = uniq("odd-email-leadgen");
    const name = uniq("Odd Email Lead");
    registerFixture({
      id: leadgenId,
      field_data: [
        { name: "full_name", values: [name] },
        { name: "email", values: ["not-an-email"] },
      ],
    });

    const result = await ingestMetaLead(leadgenId);
    expect(result.created).toBe(true);

    const lead = await prisma.lead.findUnique({ where: { id: result.leadId } });
    expect(lead).toMatchObject({ name, source: "meta", email: "not-an-email" });
  });
});

describe("meta webhook route", () => {
  async function loadRoute() {
    return import("@/app/api/integrations/meta/webhook/route");
  }

  function sign(body: string) {
    return `sha256=${createHmac("sha256", "test-app-secret").update(body).digest("hex")}`;
  }

  it("GET: correct verify token echoes hub.challenge with 200", async () => {
    const { GET } = await loadRoute();
    const res = await GET(
      new Request("http://test/api/integrations/meta/webhook?hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=abc123"),
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("abc123");
  });

  it("GET: wrong verify token is rejected with 403", async () => {
    const { GET } = await loadRoute();
    const res = await GET(
      new Request("http://test/api/integrations/meta/webhook?hub.mode=subscribe&hub.verify_token=wrong-token&hub.challenge=abc123"),
    );
    expect(res.status).toBe(403);
  });

  it("POST: correctly signed body is accepted, ingests the leadgen change, and always returns received:true", async () => {
    const { POST } = await loadRoute();
    const leadgenId = uniq("webhook-leadgen");
    const name = uniq("Webhook Meta Lead");
    registerFixture({
      id: leadgenId,
      campaign_name: "Webhook Test",
      field_data: [{ name: "full_name", values: [name] }],
    });

    const payload = JSON.stringify({
      entry: [{ changes: [{ field: "leadgen", value: { leadgen_id: leadgenId } }] }],
    });

    const res = await POST(
      new Request("http://test/api/integrations/meta/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-hub-signature-256": sign(payload) },
        body: payload,
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });

    const lead = await prisma.lead.findUnique({ where: { metaLeadgenId: leadgenId } });
    expect(lead).toMatchObject({ name, source: "meta" });
  });

  it("POST: the agent run is deferred via after() — not run before the response, runs on flush", async () => {
    const { POST } = await loadRoute();
    const leadgenId = uniq("after-leadgen");
    const name = uniq("After Meta Lead");
    registerFixture({ id: leadgenId, field_data: [{ name: "full_name", values: [name] }] });

    const payload = JSON.stringify({
      entry: [{ changes: [{ field: "leadgen", value: { leadgen_id: leadgenId } }] }],
    });

    const res = await POST(
      new Request("http://test/api/integrations/meta/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-hub-signature-256": sign(payload) },
        body: payload,
      }),
    );
    expect(res.status).toBe(200);

    // Response already returned, but the agent hasn't run yet — after()
    // only registered the callback, it wasn't invoked inline.
    expect(llmMock).not.toHaveBeenCalled();
    let lead = await prisma.lead.findUnique({ where: { metaLeadgenId: leadgenId } });
    expect(lead?.score).toBeNull();

    await flushAfter();

    expect(llmMock).toHaveBeenCalledTimes(1);
    lead = await prisma.lead.findUnique({ where: { metaLeadgenId: leadgenId } });
    expect(lead?.score).toBe(72);
  });

  it("POST: re-delivery of an already-ingested leadgen id does not schedule a second agent run", async () => {
    const { POST } = await loadRoute();
    const leadgenId = uniq("redelivery-leadgen");
    registerFixture({ id: leadgenId, field_data: [{ name: "full_name", values: [uniq("Redelivered Lead")] }] });

    const payload = JSON.stringify({
      entry: [{ changes: [{ field: "leadgen", value: { leadgen_id: leadgenId } }] }],
    });
    const makeRequest = () =>
      new Request("http://test/api/integrations/meta/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-hub-signature-256": sign(payload) },
        body: payload,
      });

    await POST(makeRequest());
    await flushAfter();
    expect(llmMock).toHaveBeenCalledTimes(1);

    // Meta (or the poller) redelivering the same leadgen_id must not
    // re-score the lead — ingestMetaLead reports created:false, and the
    // route must not schedule another after() callback for it.
    await POST(makeRequest());
    await flushAfter();
    expect(llmMock).toHaveBeenCalledTimes(1);
  });

  it("POST: a tampered body fails signature verification with 401 and ingests nothing", async () => {
    const { POST } = await loadRoute();
    const leadgenId = uniq("tampered-leadgen");
    registerFixture({
      id: leadgenId,
      field_data: [{ name: "full_name", values: [uniq("Should Not Ingest")] }],
    });

    const realPayload = JSON.stringify({
      entry: [{ changes: [{ field: "leadgen", value: { leadgen_id: leadgenId } }] }],
    });
    const signatureForRealPayload = sign(realPayload);

    // Send a different body than what was signed.
    const tamperedPayload = JSON.stringify({
      entry: [{ changes: [{ field: "leadgen", value: { leadgen_id: leadgenId, extra: "tampered" } }] }],
    });

    const res = await POST(
      new Request("http://test/api/integrations/meta/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-hub-signature-256": signatureForRealPayload },
        body: tamperedPayload,
      }),
    );

    expect(res.status).toBe(401);
    const lead = await prisma.lead.findUnique({ where: { metaLeadgenId: leadgenId } });
    expect(lead).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("POST: a missing signature header is rejected with 401", async () => {
    const { POST } = await loadRoute();
    const payload = JSON.stringify({ entry: [] });
    const res = await POST(
      new Request("http://test/api/integrations/meta/webhook", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: payload,
      }),
    );
    expect(res.status).toBe(401);
  });

  it("POST: a validly signed but malformed-JSON body is accepted with 200 (Meta already signed it) and ingests nothing", async () => {
    const { POST } = await loadRoute();
    const body = "not valid json{{{";
    const res = await POST(
      new Request("http://test/api/integrations/meta/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-hub-signature-256": sign(body) },
        body,
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("POST: an ingest failure for one change does not fail the rest of the batch", async () => {
    const { POST } = await loadRoute();
    const okLeadgenId = uniq("batch-ok-leadgen");
    const name = uniq("Batch OK Lead");
    registerFixture({ id: okLeadgenId, field_data: [{ name: "full_name", values: [name] }] });
    // badLeadgenId is deliberately never registered -> ingestMetaLead throws for it.
    const badLeadgenId = uniq("batch-bad-leadgen");

    const payload = JSON.stringify({
      entry: [
        {
          changes: [
            { field: "leadgen", value: { leadgen_id: badLeadgenId } },
            { field: "leadgen", value: { leadgen_id: okLeadgenId } },
          ],
        },
      ],
    });

    const res = await POST(
      new Request("http://test/api/integrations/meta/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-hub-signature-256": sign(payload) },
        body: payload,
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
    const lead = await prisma.lead.findUnique({ where: { metaLeadgenId: okLeadgenId } });
    expect(lead).toMatchObject({ name });
  });
});
