import { prisma } from "@/lib/db";
import { Prisma, type Invoice } from "@prisma/client";
import { toNum } from "@/lib/money";
import { computeQuote } from "@/lib/quotes/totals";
import type { QuoteServiceRecord } from "@/lib/repos/quotes";

const DUE_MS = 14 * 24 * 60 * 60 * 1000;

export type InvoiceApi = Omit<Invoice, "subtotal" | "vat" | "total" | "lineItems"> & {
  subtotal: number;
  vat: number;
  total: number;
  lineItems: QuoteServiceRecord[];
};

function toInvoiceApi(invoice: Invoice): InvoiceApi {
  const { subtotal, vat, total, lineItems, ...rest } = invoice;
  return {
    ...rest,
    subtotal: toNum(subtotal),
    vat: toNum(vat),
    total: toNum(total),
    lineItems: lineItems as unknown as QuoteServiceRecord[],
  };
}

export async function listInvoices(): Promise<InvoiceApi[]> {
  const invoices = await prisma.invoice.findMany({ orderBy: { createdAt: "desc" } });
  return invoices.map(toInvoiceApi);
}

export async function getInvoice(id: string): Promise<InvoiceApi | null> {
  const invoice = await prisma.invoice.findUnique({ where: { id } });
  return invoice ? toInvoiceApi(invoice) : null;
}

export async function deleteInvoice(id: string): Promise<boolean> {
  try {
    await prisma.invoice.delete({ where: { id } });
    return true;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") return false;
    throw e;
  }
}

export type CreateInvoiceArgs = {
  quote: {
    id: string;
    company: string;
    contact: string;
    email?: string | null;
    users: number;
    services: QuoteServiceRecord[];
  };
  clientId: string;
};

// Allocates the next IN-#### number from Invoice_number_seq and derives
// lineItems + totals from the quote's services/users — never trusts stored
// quote totals. Accepts a Prisma transaction client so callers (e.g. the
// accept-quote flow) can compose this inside their own $transaction.
export async function createInvoice(tx: Prisma.TransactionClient, args: CreateInvoiceArgs): Promise<InvoiceApi> {
  const { quote, clientId } = args;
  const { subtotal, vat, total } = computeQuote(quote.services, quote.users);

  const rows = await tx.$queryRaw<{ nextval: bigint }[]>`SELECT nextval('"Invoice_number_seq"') AS nextval`;
  const number = `IN-${rows[0]!.nextval}`;

  const issuedAt = new Date();
  const dueAt = new Date(issuedAt.getTime() + DUE_MS);

  const invoice = await tx.invoice.create({
    data: {
      number,
      clientId,
      quoteId: quote.id,
      company: quote.company,
      contact: quote.contact,
      email: quote.email ?? null,
      lineItems: quote.services as unknown as Prisma.InputJsonValue,
      subtotal,
      vat,
      total,
      status: "sent",
      issuedAt,
      dueAt,
    },
  });

  return toInvoiceApi(invoice);
}
