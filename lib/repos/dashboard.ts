import { prisma } from "@/lib/db";
import { toNum } from "@/lib/money";
import { buildInflow, buildNeedsAttention, buildStats, type DashboardApi } from "@/lib/dashboard";

const LEAD_SELECT = {
  id: true,
  name: true,
  company: true,
  message: true,
  source: true,
  status: true,
  score: true,
  createdAt: true,
} as const;

// Shared dashboard aggregation. Called by both GET /api/dashboard (client
// refresh) and the server-rendered dashboard page (initial paint), so the two
// can never drift.
export async function getDashboardData(now: Date = new Date()): Promise<DashboardApi> {
  const [leads, clients, autoSentReplies, activity] = await Promise.all([
    prisma.lead.findMany({ select: LEAD_SELECT }),
    prisma.client.findMany({ select: { stage: true, mrr: true } }),
    prisma.agentReply.findMany({ where: { state: "auto_sent" }, select: { state: true, createdAt: true } }),
    prisma.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, kind: true, summary: true, createdAt: true },
    }),
  ]);

  const clientRows = clients.map((c) => ({ stage: c.stage, mrr: toNum(c.mrr) }));

  return {
    stats: buildStats(leads, clientRows, autoSentReplies, now),
    inflow: buildInflow(leads, now),
    needsAttention: buildNeedsAttention(leads),
    activity,
  };
}
