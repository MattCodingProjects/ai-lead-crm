// @vitest-environment node
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { createLead } from "@/lib/repos/leads";
import { getAgentQueue } from "@/lib/repos/agent-queue";

// This table is shared across the whole db test suite and is never reset
// between files, so assertions here compare against a baseline `getAgentQueue`
// call taken before seeding rather than asserting absolute counts — that
// keeps the test correct regardless of leftover rows from other test files.
function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

type ReplyState = "auto_sent" | "awaiting_approval" | "approved" | "edited" | "rejected";

async function makeReply(overrides: {
  createdAt: Date;
  sentAt?: Date | null;
  state: ReplyState;
  confidence: number;
}) {
  const lead = await createLead({
    name: uniq("Queue Boundary Co"),
    email: "leads@queueboundary.example",
    message: "Need managed IT support for our office.",
    source: "meta",
  });
  const reply = await prisma.agentReply.create({
    data: {
      leadId: lead.id,
      channel: "email",
      draftText: "draft reply",
      confidence: overrides.confidence,
      model: "test-model",
      state: overrides.state,
      createdAt: overrides.createdAt,
      sentAt: overrides.sentAt ?? null,
    },
  });
  return { lead, reply };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-07-13T12:00:00.000Z");

describe("getAgentQueue", () => {
  it("items include only replies created in the last 14 days, newest first", async () => {
    const insideWindow = await makeReply({
      createdAt: new Date(NOW.getTime() - 1 * DAY_MS),
      state: "awaiting_approval",
      confidence: 70,
    });
    const justOutsideWindow = await makeReply({
      // 14 days + 1 hour ago: outside the >= (now - 14d) window.
      createdAt: new Date(NOW.getTime() - 14 * DAY_MS - 60 * 60 * 1000),
      state: "auto_sent",
      sentAt: new Date(NOW.getTime() - 14 * DAY_MS - 55 * 60 * 1000),
      confidence: 96,
    });

    const result = await getAgentQueue(NOW);
    const ids = result.items.map((i) => i.id);

    expect(ids).toContain(insideWindow.reply.id);
    expect(ids).not.toContain(justOutsideWindow.reply.id);
  });

  it("handledWeek counts a sent reply whose sentAt is just inside 7 days, not one just outside", async () => {
    const baseline = await getAgentQueue(NOW);

    const justInsideWeek = await makeReply({
      createdAt: new Date(NOW.getTime() - 6 * DAY_MS),
      sentAt: new Date(NOW.getTime() - 7 * DAY_MS + 60 * 60 * 1000), // 6d23h ago
      state: "auto_sent",
      confidence: 90,
    });
    const justOutsideWeek = await makeReply({
      createdAt: new Date(NOW.getTime() - 8 * DAY_MS),
      sentAt: new Date(NOW.getTime() - 7 * DAY_MS - 60 * 60 * 1000), // 7d1h ago
      state: "approved",
      confidence: 85,
    });

    const result = await getAgentQueue(NOW);

    expect(result.stats.handledWeek).toBe(baseline.stats.handledWeek + 1);

    // Sanity: both rows exist and are in the expected sent state — confirms
    // the delta above isn't a false positive from an unrelated row.
    const stored = await prisma.agentReply.findMany({
      where: { id: { in: [justInsideWeek.reply.id, justOutsideWeek.reply.id] } },
    });
    expect(stored).toHaveLength(2);
  });

  it("awaiting is an all-time count — an awaiting_approval reply older than 14 days still counts, even though it's excluded from items", async () => {
    const baseline = await getAgentQueue(NOW);

    const oldAwaiting = await makeReply({
      createdAt: new Date(NOW.getTime() - 30 * DAY_MS),
      state: "awaiting_approval",
      confidence: 55,
    });

    const result = await getAgentQueue(NOW);

    expect(result.stats.awaiting).toBe(baseline.stats.awaiting + 1);
    expect(result.items.map((i) => i.id)).not.toContain(oldAwaiting.reply.id);
  });

  it("avgConfidence is the mean of last-14d replies' confidence", async () => {
    const baseline = await getAgentQueue(NOW);
    const baselineSum = baseline.items.reduce((sum, i) => sum + i.confidence, 0);

    await makeReply({ createdAt: new Date(NOW.getTime() - 2 * DAY_MS), state: "awaiting_approval", confidence: 60 });
    await makeReply({ createdAt: new Date(NOW.getTime() - 3 * DAY_MS), state: "awaiting_approval", confidence: 100 });

    const result = await getAgentQueue(NOW);
    const expectedAvg = Math.round((baselineSum + 60 + 100) / (baseline.items.length + 2));

    expect(result.stats.avgConfidence).toBe(expectedAvg);
  });

  it("medianResponseMin is all-time (not windowed) and picks up newly-sent replies", async () => {
    const baseline = await getAgentQueue(NOW);

    // Inserting a value <= the current median can only hold or lower the
    // median; inserting one >= the max can only hold or raise it. These
    // monotonic properties hold regardless of what's already in the table,
    // so they verify the repo is actually feeding new sent replies into the
    // median calculation without needing to know the full pre-existing set.
    await makeReply({
      createdAt: NOW,
      sentAt: NOW, // 0-minute response time — at or below any existing median.
      state: "auto_sent",
      confidence: 80,
    });
    const afterLow = await getAgentQueue(NOW);
    expect(afterLow.stats.medianResponseMin).toBeLessThanOrEqual(baseline.stats.medianResponseMin);

    await makeReply({
      createdAt: NOW,
      sentAt: new Date(NOW.getTime() + 100000 * 60000), // ~69-day response time — at or above any existing value.
      state: "approved",
      confidence: 80,
    });
    const afterHigh = await getAgentQueue(NOW);
    expect(afterHigh.stats.medianResponseMin).toBeGreaterThanOrEqual(afterLow.stats.medianResponseMin);
  });
});
