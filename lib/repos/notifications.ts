import { prisma } from "@/lib/db";

export type NotificationItem = {
  id: string;
  kind: string;
  text: string;
  href: string;
  createdAt: Date;
  actionable: boolean;
};

export type NotificationsData = {
  // Count of things genuinely waiting on a human (drives the bell dot). This
  // is the true total, not the length of the truncated `items` list.
  actionCount: number;
  items: NotificationItem[];
};

const TAKE_PER_SOURCE = 6;
const ACTIVITY_TAKE = 8;
const MAX_ITEMS = 14;

function activityHref(refType: string | null, refId: string | null): string {
  if (refType === "lead" && refId) return `/leads?lead=${refId}`;
  if (refType === "client") return "/clients";
  if (refType === "quote") return "/quotes";
  return "/";
}

// Feeds the top-bar bell. Two tiers: items a human must act on (new leads to
// triage, AI replies awaiting approval) shown first, then a recent-activity
// tail for context.
export async function getNotifications(): Promise<NotificationsData> {
  const [newLeads, awaitingReplies, newLeadCount, awaitingCount, activity] = await Promise.all([
    prisma.lead.findMany({
      where: { status: { in: ["new", "reviewing"] } },
      orderBy: { createdAt: "desc" },
      take: TAKE_PER_SOURCE,
      select: { id: true, name: true, company: true, source: true, createdAt: true },
    }),
    prisma.agentReply.findMany({
      where: { state: "awaiting_approval" },
      orderBy: { createdAt: "desc" },
      take: TAKE_PER_SOURCE,
      select: { id: true, createdAt: true, lead: { select: { name: true } } },
    }),
    prisma.lead.count({ where: { status: { in: ["new", "reviewing"] } } }),
    prisma.agentReply.count({ where: { state: "awaiting_approval" } }),
    prisma.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: ACTIVITY_TAKE,
      select: { id: true, kind: true, summary: true, createdAt: true, refType: true, refId: true },
    }),
  ]);

  const leadItems: NotificationItem[] = newLeads.map((l) => ({
    id: `lead-${l.id}`,
    kind: "lead",
    text: `New lead — ${l.name}${l.company ? ` · ${l.company}` : ""}`,
    href: `/leads?lead=${l.id}`,
    createdAt: l.createdAt,
    actionable: true,
  }));

  const replyItems: NotificationItem[] = awaitingReplies.map((r) => ({
    id: `reply-${r.id}`,
    kind: "reply",
    text: `Reply awaiting approval — ${r.lead.name}`,
    href: "/agent",
    createdAt: r.createdAt,
    actionable: true,
  }));

  const activityItems: NotificationItem[] = activity.map((a) => ({
    id: `activity-${a.id}`,
    kind: a.kind,
    text: a.summary,
    href: activityHref(a.refType, a.refId),
    createdAt: a.createdAt,
    actionable: false,
  }));

  const actionItems = [...leadItems, ...replyItems].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );

  return {
    actionCount: newLeadCount + awaitingCount,
    items: [...actionItems, ...activityItems].slice(0, MAX_ITEMS),
  };
}
