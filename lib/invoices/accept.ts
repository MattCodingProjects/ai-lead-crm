import { prisma } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { createInvoice } from "@/lib/repos/invoices";
import type { QuoteServiceRecord } from "@/lib/repos/quotes";

export class QuoteNotFoundError extends Error {
  constructor(public readonly id: string) {
    super(`Quote not found: ${id}`);
    this.name = "QuoteNotFoundError";
  }
}

export type AcceptQuoteResult = { clientId: string; invoiceId: string; invoiceNumber: string };

// The two catalog keys (lib/quotes/catalog.ts QUOTE_SERVICES) that put a
// client in the "secure" tier when switched on for the accepted quote.
const SECURE_TIER_KEYS = new Set(["security", "monitor"]);

function tierFor(services: QuoteServiceRecord[]): "core" | "secure" {
  return services.some((s) => SECURE_TIER_KEYS.has(s.key) && s.on) ? "secure" : "core";
}

// One atomic transaction: accept the quote, activate (or create) its client
// at the quote's monthly total, and create the invoice. Idempotent — a
// second call on an already-accepted quote returns the invoice/client that
// were created the first time rather than creating duplicates.
export async function acceptQuote(quoteId: string, actor: string): Promise<AcceptQuoteResult> {
  return prisma.$transaction(async (tx) => {
    const quote = await tx.quote.findUnique({ where: { id: quoteId } });
    if (!quote) throw new QuoteNotFoundError(quoteId);

    if (quote.status === "accepted") {
      const existingInvoice = await tx.invoice.findUnique({ where: { quoteId } });
      if (existingInvoice) {
        if (!existingInvoice.clientId) {
          throw new Error(`Invoice ${existingInvoice.id} for quote ${quoteId} has no client`);
        }
        return {
          clientId: existingInvoice.clientId,
          invoiceId: existingInvoice.id,
          invoiceNumber: existingInvoice.number,
        };
      }
    }

    await tx.quote.update({ where: { id: quoteId }, data: { status: "accepted" } });

    const services = quote.services as unknown as QuoteServiceRecord[];
    const tier = tierFor(services);
    const mrr = quote.total;

    let clientId: string;

    if (quote.clientId) {
      const client = await tx.client.update({
        where: { id: quote.clientId },
        data: { stage: "current", mrr, tier },
      });
      clientId = client.id;
    } else if (quote.leadId) {
      const lead = await tx.lead.findUnique({ where: { id: quote.leadId } });
      if (!lead) throw new Error(`Quote ${quoteId} references missing lead ${quote.leadId}`);

      // Mirrors qualifyLead's client-creation shape (lib/repos/leads.ts) —
      // that function runs its own $transaction so it can't be called here.
      const client = await tx.client.create({
        data: {
          name: lead.company ?? lead.name,
          contact: lead.name,
          email: lead.email,
          phone: lead.phone,
          users: parseInt(lead.teamSize ?? "", 10) || 1,
          tier,
          stage: "current",
          mrr,
          sinceLabel: lead.score != null ? `Lead · ${lead.score} score` : "Lead",
          nextAction: "Scope call to book",
        },
      });
      clientId = client.id;

      await tx.lead.update({ where: { id: quote.leadId }, data: { status: "qualified", clientId } });
    } else {
      const client = await tx.client.create({
        data: {
          name: quote.company,
          contact: quote.contact,
          email: quote.email,
          users: quote.users,
          tier,
          stage: "current",
          mrr,
        },
      });
      clientId = client.id;
    }

    const invoice = await createInvoice(tx, {
      quote: {
        id: quote.id,
        company: quote.company,
        contact: quote.contact,
        email: quote.email,
        users: quote.users,
        services,
      },
      clientId,
    });

    await logActivity({
      kind: "quote_accepted",
      summary: `accepted quote ${quote.number}`,
      refType: "quote",
      refId: quote.id,
      actor,
    });
    await logActivity({
      kind: "client_activated",
      summary: `activated client ${clientId} at ${mrr}/mo`,
      refType: "client",
      refId: clientId,
      actor,
    });
    await logActivity({
      kind: "invoice_created",
      summary: `created invoice ${invoice.number} for quote ${quote.number}`,
      refType: "invoice",
      refId: invoice.id,
      actor,
    });

    return { clientId, invoiceId: invoice.id, invoiceNumber: invoice.number };
  });
}
