import { prisma } from "@/lib/db";
import { computeQueueStats, type QueueStats } from "@/lib/agent/stats";

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const SENT_STATES = ["auto_sent", "approved", "edited"] as const;

export type AgentQueueItem = {
  id: string;
  leadId: string;
  leadName: string;
  company: string | null;
  // Transmission channel (email/whatsapp) — not what the UI badges as the
  // row's channel, which is `source` (the lead's origin) instead.
  channel: string;
  source: string;
  draftText: string;
  confidence: number;
  state: string;
  createdAt: Date;
};

export type AgentQueueData = {
  stats: QueueStats;
  items: AgentQueueItem[];
};

export async function getAgentQueue(now: Date = new Date()): Promise<AgentQueueData> {
  const since14d = new Date(now.getTime() - FOURTEEN_DAYS_MS);
  const since7d = new Date(now.getTime() - SEVEN_DAYS_MS);

  const [last14d, sentLast7d, allAwaitingCount, allSent] = await Promise.all([
    prisma.agentReply.findMany({
      where: { createdAt: { gte: since14d } },
      orderBy: { createdAt: "desc" },
      include: { lead: { select: { name: true, company: true, source: true } } },
    }),
    prisma.agentReply.findMany({
      where: { state: { in: [...SENT_STATES] }, sentAt: { gte: since7d } },
      select: { state: true, confidence: true, createdAt: true, sentAt: true },
    }),
    prisma.agentReply.count({ where: { state: "awaiting_approval" } }),
    prisma.agentReply.findMany({
      where: { state: { in: [...SENT_STATES] } },
      select: { state: true, confidence: true, createdAt: true, sentAt: true },
    }),
  ]);

  const stats = computeQueueStats({ last14d, sentLast7d, allAwaitingCount, allSent });

  const items: AgentQueueItem[] = last14d.map((r) => ({
    id: r.id,
    leadId: r.leadId,
    leadName: r.lead.name,
    company: r.lead.company,
    channel: r.channel,
    source: r.lead.source,
    draftText: r.draftText,
    confidence: r.confidence,
    state: r.state,
    createdAt: r.createdAt,
  }));

  return { stats, items };
}
