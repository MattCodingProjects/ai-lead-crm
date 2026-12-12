import { describe, it, expect } from "vitest";
import { buildInflow, buildStats, buildNeedsAttention } from "@/lib/dashboard";
import type { DashboardLeadRow, DashboardClientRow, DashboardReplyRow } from "@/lib/dashboard";

const NOW = new Date("2026-07-13T12:00:00");

function lead(overrides: Partial<DashboardLeadRow> & { id: string }): DashboardLeadRow {
  return {
    name: "Test Lead",
    company: null,
    message: "hello",
    source: "website",
    status: "new",
    score: null,
    createdAt: NOW,
    ...overrides,
  };
}

describe("buildInflow", () => {
  it("returns 14 buckets, oldest first, labelled by day-of-month", () => {
    const buckets = buildInflow([], NOW);
    expect(buckets).toHaveLength(14);
    expect(buckets[13]!.d).toBe("13"); // today, last bucket
    expect(buckets[0]!.d).toBe("30"); // 13 days before 13 July -> 30 June
  });

  it("buckets meta leads separately from website/whatsapp/referral leads", () => {
    const buckets = buildInflow(
      [
        lead({ id: "1", source: "meta", createdAt: NOW }),
        lead({ id: "2", source: "website", createdAt: NOW }),
        lead({ id: "3", source: "whatsapp", createdAt: NOW }),
        lead({ id: "4", source: "referral", createdAt: NOW }),
      ],
      NOW,
    );
    const today = buckets[13]!;
    expect(today.meta).toBe(1);
    expect(today.site).toBe(3);
  });

  it("places a lead exactly 13 days old in the first bucket", () => {
    const thirteenDaysAgo = new Date("2026-06-30T09:00:00");
    const buckets = buildInflow([lead({ id: "1", source: "meta", createdAt: thirteenDaysAgo })], NOW);
    expect(buckets[0]!.meta).toBe(1);
    expect(buckets[0]!.d).toBe("30");
  });

  it("excludes leads older than 14 days and leads created after now", () => {
    const fourteenDaysAgo = new Date("2026-06-29T09:00:00");
    const future = new Date("2026-07-14T09:00:00");
    const buckets = buildInflow(
      [lead({ id: "1", source: "meta", createdAt: fourteenDaysAgo }), lead({ id: "2", source: "meta", createdAt: future })],
      NOW,
    );
    const totalMeta = buckets.reduce((sum, b) => sum + b.meta, 0);
    expect(totalMeta).toBe(0);
  });

  it("buildInflow buckets a google lead into its own series, not site", () => {
    const now = new Date(2026, 6, 20, 12, 0, 0);
    const leads = [
      lead({ id: "1", source: "google", createdAt: new Date(2026, 6, 20, 9, 0, 0) }),
      lead({ id: "2", source: "website", createdAt: new Date(2026, 6, 20, 9, 0, 0) }),
      lead({ id: "3", source: "meta", createdAt: new Date(2026, 6, 20, 9, 0, 0) }),
    ];
    const buckets = buildInflow(leads, now);
    const today = buckets[buckets.length - 1]!;
    expect(today).toMatchObject({ meta: 1, google: 1, site: 1 });
  });
});

describe("buildStats", () => {
  const clients: DashboardClientRow[] = [
    { stage: "current", mrr: 6000 },
    { stage: "current", mrr: 3000 },
    { stage: "future", mrr: 3200 },
    { stage: "potential", mrr: 1800 },
  ];

  it("counts new leads, meta and site leads within the last 14 days only", () => {
    const oldLead = lead({ id: "old", source: "meta", createdAt: new Date("2026-06-01T09:00:00") });
    const leads: DashboardLeadRow[] = [
      lead({ id: "1", source: "meta", createdAt: NOW }),
      lead({ id: "2", source: "website", createdAt: NOW }),
      lead({ id: "3", source: "whatsapp", createdAt: NOW }),
      oldLead,
    ];
    const stats = buildStats(leads, clients, [], NOW);
    expect(stats.newLeads14d).toBe(3);
    expect(stats.meta14d).toBe(1);
    expect(stats.site14d).toBe(2);
  });

  it("sums MRR of non-current clients into pipelineMrr and counts current clients as activeClients", () => {
    const stats = buildStats([], clients, [], NOW);
    expect(stats.pipelineMrr).toBe(5000);
    expect(stats.activeClients).toBe(2);
  });

  it("computes autoHandledPct as a rounded percentage of auto-sent replies over new leads", () => {
    const leads: DashboardLeadRow[] = [
      lead({ id: "1", createdAt: NOW }),
      lead({ id: "2", createdAt: NOW }),
      lead({ id: "3", createdAt: NOW }),
    ];
    const replies: DashboardReplyRow[] = [
      { state: "auto_sent", createdAt: NOW },
      { state: "auto_sent", createdAt: NOW },
    ];
    const stats = buildStats(leads, [], replies, NOW);
    expect(stats.autoHandledPct).toBe(67); // round(100 * 2/3)
  });

  it("guards against division by zero when there are no leads in the last 14 days", () => {
    const stats = buildStats([], [], [], NOW);
    expect(stats.autoHandledPct).toBe(0);
    expect(Number.isFinite(stats.autoHandledPct)).toBe(true);
  });

  it("ignores auto-sent replies outside the 14-day window", () => {
    const leads: DashboardLeadRow[] = [lead({ id: "1", createdAt: NOW })];
    const replies: DashboardReplyRow[] = [{ state: "auto_sent", createdAt: new Date("2026-06-01T09:00:00") }];
    const stats = buildStats(leads, [], replies, NOW);
    expect(stats.autoHandledPct).toBe(0);
  });

  it("buildStats counts google14d separately from meta and site", () => {
    const now = new Date(2026, 6, 20, 12, 0, 0);
    const leads = [
      lead({ id: "1", source: "google", createdAt: new Date(2026, 6, 19) }),
      lead({ id: "2", source: "meta", createdAt: new Date(2026, 6, 19) }),
      lead({ id: "3", source: "whatsapp", createdAt: new Date(2026, 6, 19) }),
    ];
    const stats = buildStats(leads, [], [], now);
    expect(stats.newLeads14d).toBe(3);
    expect(stats.meta14d).toBe(1);
    expect(stats.google14d).toBe(1);
    expect(stats.site14d).toBe(1);
  });
});

describe("buildNeedsAttention", () => {
  it("keeps only new and reviewing leads", () => {
    const leads: DashboardLeadRow[] = [
      lead({ id: "1", status: "new", score: 50 }),
      lead({ id: "2", status: "reviewing", score: 60 }),
      lead({ id: "3", status: "qualified", score: 90 }),
      lead({ id: "4", status: "disqualified", score: 10 }),
    ];
    const result = buildNeedsAttention(leads);
    expect(result.map((r) => r.id)).toEqual(["2", "1"]);
  });

  it("orders by score descending with null scores last", () => {
    const leads: DashboardLeadRow[] = [
      lead({ id: "low", status: "new", score: 40 }),
      lead({ id: "none", status: "new", score: null }),
      lead({ id: "high", status: "new", score: 90 }),
      lead({ id: "mid", status: "reviewing", score: 65 }),
    ];
    const result = buildNeedsAttention(leads);
    expect(result.map((r) => r.id)).toEqual(["high", "mid", "low", "none"]);
  });

  it("caps the result at 5 rows", () => {
    const leads: DashboardLeadRow[] = Array.from({ length: 8 }, (_, i) =>
      lead({ id: `lead-${i}`, status: "new", score: i }),
    );
    const result = buildNeedsAttention(leads);
    expect(result).toHaveLength(5);
  });

  it("maps to the needs-attention row shape", () => {
    const leads: DashboardLeadRow[] = [
      lead({ id: "1", name: "Priya Naidoo", company: "Naidoo & Co", message: "Need support", source: "meta", status: "new", score: 82 }),
    ];
    expect(buildNeedsAttention(leads)).toEqual([
      { id: "1", name: "Priya Naidoo", company: "Naidoo & Co", message: "Need support", source: "meta", score: 82 },
    ]);
  });
});
