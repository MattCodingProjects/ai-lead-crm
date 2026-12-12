import { describe, expect, it } from "vitest";
import { median, computeQueueStats, type ReplyForStats } from "@/lib/agent/stats";

describe("median", () => {
  it("returns 0 for an empty array", () => {
    expect(median([])).toBe(0);
  });

  it("returns the middle value for an odd-length array", () => {
    expect(median([5, 1, 3])).toBe(3);
  });

  it("averages the two middle values for an even-length array", () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});

function reply(overrides: Partial<ReplyForStats>): ReplyForStats {
  return { state: "awaiting_approval", confidence: 80, createdAt: new Date(), sentAt: null, ...overrides };
}

describe("computeQueueStats", () => {
  it("all zero/empty when there is no data", () => {
    const stats = computeQueueStats({ last14d: [], sentLast7d: [], allAwaitingCount: 0, allSent: [] });
    expect(stats).toEqual({ handledWeek: 0, avgConfidence: 0, awaiting: 0, medianResponseMin: 0 });
  });

  it("avgConfidence is the mean of last14d replies of any state", () => {
    const last14d = [reply({ confidence: 90 }), reply({ confidence: 70 }), reply({ confidence: 100, state: "rejected" })];
    const stats = computeQueueStats({ last14d, sentLast7d: [], allAwaitingCount: 0, allSent: [] });
    expect(stats.avgConfidence).toBe(87); // (90+70+100)/3 = 86.67 -> rounds to 87
  });

  it("handledWeek counts only sent-state replies from the sentLast7d set", () => {
    const sentLast7d = [
      reply({ state: "auto_sent" }),
      reply({ state: "approved" }),
      reply({ state: "edited" }),
      reply({ state: "rejected" }), // caller shouldn't include this, but the helper filters defensively
    ];
    const stats = computeQueueStats({ last14d: [], sentLast7d, allAwaitingCount: 0, allSent: [] });
    expect(stats.handledWeek).toBe(3);
  });

  it("awaiting passes through allAwaitingCount untouched (an all-time count)", () => {
    const stats = computeQueueStats({ last14d: [], sentLast7d: [], allAwaitingCount: 7, allSent: [] });
    expect(stats.awaiting).toBe(7);
  });

  it("medianResponseMin is the median of (sentAt - createdAt) minutes across all sent replies", () => {
    const base = new Date("2026-07-01T00:00:00Z");
    const allSent = [
      reply({ state: "auto_sent", createdAt: base, sentAt: new Date(base.getTime() + 2 * 60000) }),
      reply({ state: "approved", createdAt: base, sentAt: new Date(base.getTime() + 4 * 60000) }),
      reply({ state: "edited", createdAt: base, sentAt: new Date(base.getTime() + 60 * 60000) }),
    ];
    const stats = computeQueueStats({ last14d: [], sentLast7d: [], allAwaitingCount: 0, allSent });
    expect(stats.medianResponseMin).toBe(4);
  });

  it("medianResponseMin ignores replies without a sentAt (not yet sent)", () => {
    const base = new Date("2026-07-01T00:00:00Z");
    const allSent = [
      reply({ state: "auto_sent", createdAt: base, sentAt: new Date(base.getTime() + 10 * 60000) }),
      reply({ state: "awaiting_approval", createdAt: base, sentAt: null }),
    ];
    const stats = computeQueueStats({ last14d: [], sentLast7d: [], allAwaitingCount: 0, allSent });
    expect(stats.medianResponseMin).toBe(10);
  });
});
