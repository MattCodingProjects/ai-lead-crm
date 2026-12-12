import type { ClientStage, LeadSource, LeadStatus } from "@prisma/client";

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 14;
const SITE_SOURCES = new Set<LeadSource>(["website", "whatsapp", "referral"]);

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// Whole calendar days between `from` and `to` (positive when `from` is
// earlier). Used to bucket by local day regardless of time-of-day.
function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

function within14Days(d: Date, now: Date): boolean {
  const diff = daysBetween(d, now);
  return diff >= 0 && diff < WINDOW_DAYS;
}

export type DashboardLeadRow = {
  id: string;
  name: string;
  company: string | null;
  message: string;
  source: LeadSource;
  status: LeadStatus;
  score: number | null;
  createdAt: Date;
};

export type DashboardClientRow = {
  stage: ClientStage;
  mrr: number;
};

export type DashboardReplyRow = {
  state: string;
  createdAt: Date;
};

export type ActivityRow = {
  id: string;
  summary: string;
  kind: string;
  createdAt: Date;
};

export type InflowBucket = { d: string; meta: number; google: number; site: number };

// 14 daily buckets ending today, oldest first. `d` is the bucket's own
// day-of-month (2-digit), independent of any lead in it.
export function buildInflow(leads: DashboardLeadRow[], now: Date): InflowBucket[] {
  const today = startOfDay(now);
  const buckets: InflowBucket[] = Array.from({ length: WINDOW_DAYS }, (_, i) => {
    const day = new Date(today.getTime() - (WINDOW_DAYS - 1 - i) * DAY_MS);
    return { d: String(day.getDate()).padStart(2, "0"), meta: 0, google: 0, site: 0 };
  });

  for (const lead of leads) {
    const diff = daysBetween(lead.createdAt, now);
    if (diff < 0 || diff >= WINDOW_DAYS) continue;
    const bucket = buckets[WINDOW_DAYS - 1 - diff]!;
    if (lead.source === "meta") bucket.meta++;
    else if (lead.source === "google") bucket.google++;
    else if (SITE_SOURCES.has(lead.source)) bucket.site++;
  }

  return buckets;
}

export type DashboardStats = {
  newLeads14d: number;
  meta14d: number;
  google14d: number;
  site14d: number;
  pipelineMrr: number;
  activeClients: number;
  autoHandledPct: number;
};

export function buildStats(
  leads: DashboardLeadRow[],
  clients: DashboardClientRow[],
  autoSentReplies: DashboardReplyRow[],
  now: Date,
): DashboardStats {
  const leads14d = leads.filter((l) => within14Days(l.createdAt, now));
  const newLeads14d = leads14d.length;
  const meta14d = leads14d.filter((l) => l.source === "meta").length;
  const google14d = leads14d.filter((l) => l.source === "google").length;
  const site14d = leads14d.filter((l) => SITE_SOURCES.has(l.source)).length;

  const pipelineMrr = clients.filter((c) => c.stage !== "current").reduce((sum, c) => sum + c.mrr, 0);
  const activeClients = clients.filter((c) => c.stage === "current").length;

  const autoSent14d = autoSentReplies.filter((r) => within14Days(r.createdAt, now)).length;
  const autoHandledPct = Math.round((100 * autoSent14d) / Math.max(1, newLeads14d));

  return { newLeads14d, meta14d, google14d, site14d, pipelineMrr, activeClients, autoHandledPct };
}

export type NeedsAttentionRow = {
  id: string;
  name: string;
  company: string | null;
  message: string;
  source: LeadSource;
  score: number | null;
};

// status new|reviewing, ordered by score desc with nulls last, top 5.
export function buildNeedsAttention(leads: DashboardLeadRow[]): NeedsAttentionRow[] {
  return leads
    .filter((l) => l.status === "new" || l.status === "reviewing")
    .slice()
    .sort((a, b) => {
      if (a.score == null) return b.score == null ? 0 : 1;
      if (b.score == null) return -1;
      return b.score - a.score;
    })
    .slice(0, 5)
    .map((l) => ({ id: l.id, name: l.name, company: l.company, message: l.message, source: l.source, score: l.score }));
}

export type DashboardApi = {
  stats: DashboardStats;
  inflow: InflowBucket[];
  needsAttention: NeedsAttentionRow[];
  activity: ActivityRow[];
};
