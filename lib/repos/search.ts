import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { toNum } from "@/lib/money";

export type SearchLeadHit = { id: string; name: string; company: string | null; source: string; status: string };
export type SearchClientHit = { id: string; name: string; contact: string; stage: string };
export type SearchQuoteHit = { id: string; number: string; company: string; total: number };

export type SearchResults = {
  leads: SearchLeadHit[];
  clients: SearchClientHit[];
  quotes: SearchQuoteHit[];
};

const PER_TYPE = 5;
const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });

// Small cross-entity lookup backing the top-bar search box. Case-insensitive
// substring match over the fields a human would actually type (names,
// companies, contacts, quote numbers). Capped per type so the dropdown stays
// tight — this is a jump-to, not a report.
export async function globalSearch(query: string): Promise<SearchResults> {
  const q = query.trim();
  if (q.length === 0) return { leads: [], clients: [], quotes: [] };

  const [leads, clients, quotes] = await Promise.all([
    prisma.lead.findMany({
      where: {
        OR: [{ name: ci(q) }, { company: ci(q) }, { email: ci(q) }],
      },
      orderBy: { createdAt: "desc" },
      take: PER_TYPE,
      select: { id: true, name: true, company: true, source: true, status: true },
    }),
    prisma.client.findMany({
      where: {
        OR: [{ name: ci(q) }, { contact: ci(q) }, { email: ci(q) }],
      },
      orderBy: { createdAt: "desc" },
      take: PER_TYPE,
      select: { id: true, name: true, contact: true, stage: true },
    }),
    prisma.quote.findMany({
      where: {
        OR: [{ number: ci(q) }, { company: ci(q) }, { contact: ci(q) }],
      },
      orderBy: { createdAt: "desc" },
      take: PER_TYPE,
      select: { id: true, number: true, company: true, total: true },
    }),
  ]);

  return {
    leads,
    clients,
    // total is a Prisma.Decimal — never let it cross the API boundary raw.
    quotes: quotes.map((qt: { id: string; number: string; company: string; total: Prisma.Decimal }) => ({
      id: qt.id,
      number: qt.number,
      company: qt.company,
      total: toNum(qt.total),
    })),
  };
}
