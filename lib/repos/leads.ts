import { prisma } from "@/lib/db";
import { Prisma, type Lead } from "@prisma/client";

export type LeadApi = Omit<Lead, never> & {
  latestReply: {
    id: string;
    draftText: string;
    finalText: string | null;
    confidence: number;
    state: string;
    channel: string;
  } | null;
};

type LeadWithReplies = Lead & {
  replies: {
    id: string;
    draftText: string;
    finalText: string | null;
    confidence: number;
    state: string;
    channel: string;
  }[];
};

function toLeadApi(lead: LeadWithReplies): LeadApi {
  const { replies, ...rest } = lead;
  const latest = replies[0];
  return {
    ...rest,
    latestReply: latest
      ? {
          id: latest.id,
          draftText: latest.draftText,
          finalText: latest.finalText,
          confidence: latest.confidence,
          state: latest.state,
          channel: latest.channel,
        }
      : null,
  };
}

const LATEST_REPLY_INCLUDE = {
  replies: { orderBy: { createdAt: "desc" as const }, take: 1 },
};

export async function listLeads(filters: { source?: string; status?: string; search?: string } = {}): Promise<LeadApi[]> {
  const where: Prisma.LeadWhereInput = {};
  if (filters.source) where.source = filters.source as Prisma.LeadWhereInput["source"];
  if (filters.status) where.status = filters.status as Prisma.LeadWhereInput["status"];
  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { company: { contains: filters.search, mode: "insensitive" } },
      { email: { contains: filters.search, mode: "insensitive" } },
    ];
  }
  const leads = await prisma.lead.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: LATEST_REPLY_INCLUDE,
  });
  return leads.map(toLeadApi);
}

export async function getLead(id: string): Promise<LeadApi | null> {
  const lead = await prisma.lead.findUnique({ where: { id }, include: LATEST_REPLY_INCLUDE });
  return lead ? toLeadApi(lead) : null;
}

export type LeadCreateData = {
  name: string;
  message: string;
  source: Prisma.LeadUncheckedCreateInput["source"];
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  teamSize?: string | null;
  campaign?: string | null;
  gclid?: string | null;
  // Internal-only: not exposed by the public leadCreate Zod schema. Used by
  // the meta ingestion path (later task) for dedup.
  metaLeadgenId?: string | null;
};

export async function createLead(data: LeadCreateData): Promise<Lead> {
  return prisma.lead.create({ data });
}

export type LeadPatch = Partial<{
  name: string;
  message: string;
  source: Prisma.LeadUncheckedUpdateInput["source"];
  company: string | null;
  email: string | null;
  phone: string | null;
  teamSize: string | null;
  campaign: string | null;
  clientId: string | null;
  score: number | null;
  status: Prisma.LeadUncheckedUpdateInput["status"];
  metaLeadgenId: string | null;
}>;

export async function updateLead(id: string, patch: LeadPatch): Promise<Lead | null> {
  try {
    return await prisma.lead.update({ where: { id }, data: patch });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") return null;
    throw e;
  }
}

export type QualifyResult = { clientId: string };

// Idempotent: a lead already qualified with a client just returns that id,
// no duplicate Client row.
export async function qualifyLead(id: string): Promise<QualifyResult | null> {
  return prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findUnique({ where: { id } });
    if (!lead) return null;
    if (lead.status === "qualified" && lead.clientId) return { clientId: lead.clientId };

    const client = await tx.client.create({
      data: {
        name: lead.company ?? lead.name,
        contact: lead.name,
        email: lead.email,
        phone: lead.phone,
        users: parseInt(lead.teamSize ?? "", 10) || 1,
        tier: "core",
        stage: "potential",
        sinceLabel: lead.score != null ? `Lead · ${lead.score} score` : "Lead",
        nextAction: "Scope call to book",
      },
    });

    await tx.lead.update({ where: { id }, data: { status: "qualified", clientId: client.id } });

    return { clientId: client.id };
  });
}

export async function deleteLead(id: string): Promise<boolean> {
  try {
    await prisma.lead.delete({ where: { id } });
    return true;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") return false;
    throw e;
  }
}
