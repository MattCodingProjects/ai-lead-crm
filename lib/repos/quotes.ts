import { prisma } from "@/lib/db";
import { Prisma, type Quote } from "@prisma/client";
import { toNum } from "@/lib/money";
import { computeQuote } from "@/lib/quotes/totals";
import { resolveQuoteServices, UnknownServiceKeyError } from "@/lib/quotes/catalog";

export { UnknownServiceKeyError };

export type QuoteServiceRecord = { key: string; name: string; scope: string; ppu: number; on: boolean };

export type QuoteApi = Omit<Quote, "subtotal" | "vat" | "total" | "services"> & {
  subtotal: number;
  vat: number;
  total: number;
  services: QuoteServiceRecord[];
};

function toQuoteApi(quote: Quote): QuoteApi {
  const { subtotal, vat, total, services, ...rest } = quote;
  return {
    ...rest,
    subtotal: toNum(subtotal),
    vat: toNum(vat),
    total: toNum(total),
    services: services as unknown as QuoteServiceRecord[],
  };
}

export async function listQuotes(): Promise<QuoteApi[]> {
  const quotes = await prisma.quote.findMany({ orderBy: { createdAt: "desc" } });
  return quotes.map(toQuoteApi);
}

export async function getQuote(id: string): Promise<QuoteApi | null> {
  const quote = await prisma.quote.findUnique({ where: { id } });
  return quote ? toQuoteApi(quote) : null;
}

export type QuoteWriteData = {
  company: string;
  contact: string;
  email?: string | null;
  users: number;
  durationMonths: number;
  services: QuoteServiceRecord[];
  leadId?: string | null;
  clientId?: string | null;
  status?: string;
};

// Allocates the next Q-#### number from Quote_number_seq and recomputes
// totals from services + users inside the same transaction — client-sent
// totals are never trusted (QuoteWriteData has no subtotal/vat/total field
// at all). Pricing/copy per service is likewise never trusted: services are
// re-derived from QUOTE_SERVICES by key before totals are computed, so only
// `on` (and the key) ever come from the client (may throw
// UnknownServiceKeyError). If leadId is set, the lead flips to "quoted" in
// the same transaction so the two never disagree.
export async function createQuote(data: QuoteWriteData): Promise<QuoteApi> {
  const services = resolveQuoteServices(data.services);
  const { subtotal, vat, total } = computeQuote(services, data.users);

  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ nextval: bigint }[]>`SELECT nextval('"Quote_number_seq"') AS nextval`;
    const number = `Q-${rows[0]!.nextval}`;

    const quote = await tx.quote.create({
      data: {
        number,
        leadId: data.leadId ?? null,
        clientId: data.clientId ?? null,
        company: data.company,
        contact: data.contact,
        email: data.email ?? null,
        users: data.users,
        durationMonths: data.durationMonths,
        services: services as unknown as Prisma.InputJsonValue,
        subtotal,
        vat,
        total,
        status: data.status ?? "draft",
      },
    });

    if (data.leadId) {
      await tx.lead.update({ where: { id: data.leadId }, data: { status: "quoted" } });
    }

    return toQuoteApi(quote);
  });
}

// The form always resubmits the full quote (services + users included), so
// update recomputes totals the same way create does — re-deriving service
// pricing/copy from the catalog first (see createQuote) rather than trusting
// any client-sent figures.
export async function updateQuote(id: string, data: QuoteWriteData): Promise<QuoteApi | null> {
  const services = resolveQuoteServices(data.services);
  const { subtotal, vat, total } = computeQuote(services, data.users);

  try {
    const quote = await prisma.quote.update({
      where: { id },
      data: {
        leadId: data.leadId ?? null,
        clientId: data.clientId ?? null,
        company: data.company,
        contact: data.contact,
        email: data.email ?? null,
        users: data.users,
        durationMonths: data.durationMonths,
        services: services as unknown as Prisma.InputJsonValue,
        subtotal,
        vat,
        total,
        ...(data.status ? { status: data.status } : {}),
      },
    });
    return toQuoteApi(quote);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") return null;
    throw e;
  }
}

export async function deleteQuote(id: string): Promise<boolean> {
  try {
    await prisma.quote.delete({ where: { id } });
    return true;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") return false;
    throw e;
  }
}
