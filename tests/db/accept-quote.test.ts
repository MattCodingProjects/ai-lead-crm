// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { prisma } from "@/lib/db";
import { createLead } from "@/lib/repos/leads";
import { createQuote } from "@/lib/repos/quotes";
import { createClient } from "@/lib/repos/clients";
import { QUOTE_SERVICES } from "@/lib/quotes/catalog";
import { acceptQuote, QuoteNotFoundError } from "@/lib/invoices/accept";
import { POST } from "@/app/api/quotes/[id]/accept/route";

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "u1", email: "test@greyline.test", name: "Test User" } })),
}));

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function req(id: string) {
  return POST(new Request(`http://test/api/quotes/${id}/accept`, { method: "POST" }), {
    params: Promise.resolve({ id }),
  });
}

describe("acceptQuote", () => {
  it("quote linked to a client: activates it at mrr = quote.total, creates one invoice", async () => {
    const client = await createClient({ name: uniq("Client Co"), contact: "Jane" });
    const quote = await createQuote({
      company: client.name,
      contact: "Jane",
      users: 5,
      durationMonths: 1,
      services: QUOTE_SERVICES,
      clientId: client.id,
    });

    const result = await acceptQuote(quote.id, "actor@test");
    expect(result.clientId).toBe(client.id);
    expect(result.invoiceNumber).toMatch(/^IN-\d{4,}$/);

    const updatedClient = await prisma.client.findUnique({ where: { id: client.id } });
    expect(updatedClient?.stage).toBe("current");
    expect(Number(updatedClient?.mrr)).toBe(quote.total);

    const invoices = await prisma.invoice.findMany({ where: { quoteId: quote.id } });
    expect(invoices).toHaveLength(1);
    expect(invoices[0]!.id).toBe(result.invoiceId);

    const updatedQuote = await prisma.quote.findUnique({ where: { id: quote.id } });
    expect(updatedQuote?.status).toBe("accepted");
  });

  it("is idempotent: a second accept returns the same invoice, no dup client/invoice", async () => {
    const client = await createClient({ name: uniq("Idem Co"), contact: "Sam" });
    const quote = await createQuote({
      company: client.name,
      contact: "Sam",
      users: 3,
      durationMonths: 1,
      services: QUOTE_SERVICES,
      clientId: client.id,
    });

    const first = await acceptQuote(quote.id, "actor@test");
    const clientCountBefore = await prisma.client.count();
    const invoiceCountBefore = await prisma.invoice.count({ where: { quoteId: quote.id } });

    const second = await acceptQuote(quote.id, "actor@test");
    expect(second.invoiceId).toBe(first.invoiceId);
    expect(second.invoiceNumber).toBe(first.invoiceNumber);
    expect(second.clientId).toBe(first.clientId);

    expect(await prisma.client.count()).toBe(clientCountBefore);
    expect(await prisma.invoice.count({ where: { quoteId: quote.id } })).toBe(invoiceCountBefore);
    expect(invoiceCountBefore).toBe(1);
  });

  it("quote linked to only a lead: the lead becomes a current client", async () => {
    const name = uniq("Lead Contact");
    const company = uniq("Lead Co");
    const lead = await createLead({
      name,
      company,
      email: "lead@co.test",
      teamSize: "8",
      message: "hi",
      source: "website",
    });
    const quote = await createQuote({
      company,
      contact: name,
      users: 8,
      durationMonths: 1,
      services: QUOTE_SERVICES,
      leadId: lead.id,
    });

    const result = await acceptQuote(quote.id, "actor@test");

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("qualified");
    expect(updatedLead?.clientId).toBe(result.clientId);

    const client = await prisma.client.findUnique({ where: { id: result.clientId } });
    expect(client?.stage).toBe("current");
    expect(client?.name).toBe(company);
    expect(client?.contact).toBe(name);
    expect(Number(client?.mrr)).toBe(quote.total);
  });

  it("quote with neither client nor lead: creates a client from its snapshots", async () => {
    const company = uniq("Snapshot Co");
    const contact = "Alex";
    const quote = await createQuote({
      company,
      contact,
      email: "alex@snapshot.test",
      users: 4,
      durationMonths: 1,
      services: QUOTE_SERVICES,
    });

    const result = await acceptQuote(quote.id, "actor@test");

    const client = await prisma.client.findUnique({ where: { id: result.clientId } });
    expect(client?.name).toBe(company);
    expect(client?.contact).toBe(contact);
    expect(client?.email).toBe("alex@snapshot.test");
    expect(client?.users).toBe(4);
    expect(client?.stage).toBe("current");
    expect(Number(client?.mrr)).toBe(quote.total);
  });

  it("throws QuoteNotFoundError for an unknown quote id", async () => {
    await expect(acceptQuote(uniq("nonexistent"), "actor@test")).rejects.toBeInstanceOf(QuoteNotFoundError);
  });

  it("tier rule: secure when security or monitor is on, else core", async () => {
    const quoteSecure = await createQuote({
      company: uniq("Secure Co"),
      contact: "Pat",
      users: 2,
      durationMonths: 1,
      services: QUOTE_SERVICES, // security + monitor default on
    });
    const secureResult = await acceptQuote(quoteSecure.id, "actor@test");
    const secureClient = await prisma.client.findUnique({ where: { id: secureResult.clientId } });
    expect(secureClient?.tier).toBe("secure");

    const coreServices = QUOTE_SERVICES.map((s) =>
      s.key === "security" || s.key === "monitor" ? { ...s, on: false } : s,
    );
    const quoteCore = await createQuote({
      company: uniq("Core Co"),
      contact: "Riley",
      users: 2,
      durationMonths: 1,
      services: coreServices,
    });
    const coreResult = await acceptQuote(quoteCore.id, "actor@test");
    const coreClient = await prisma.client.findUnique({ where: { id: coreResult.clientId } });
    expect(coreClient?.tier).toBe("core");
  });

  it("logs quote_accepted, client_activated and invoice_created activity", async () => {
    const client = await createClient({ name: uniq("Activity Co"), contact: "Robin" });
    const quote = await createQuote({
      company: client.name,
      contact: "Robin",
      users: 1,
      durationMonths: 1,
      services: QUOTE_SERVICES,
      clientId: client.id,
    });

    const result = await acceptQuote(quote.id, "actor@test");

    const kinds = ["quote_accepted", "client_activated", "invoice_created"];
    for (const kind of kinds) {
      const activity = await prisma.activityLog.findFirst({ where: { kind, actor: "actor@test" } });
      expect(activity, `expected an activity log of kind ${kind}`).toBeTruthy();
    }
    const invoiceActivity = await prisma.activityLog.findFirst({
      where: { kind: "invoice_created", refId: result.invoiceId },
    });
    expect(invoiceActivity).toBeTruthy();
  });
});

describe("POST /api/quotes/[id]/accept", () => {
  it("404s for an unknown quote id", async () => {
    const res = await req(uniq("nonexistent-id"));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe("not_found");
  });

  it("200s and returns clientId/invoiceId/invoiceNumber for a valid quote", async () => {
    const client = await createClient({ name: uniq("Route Co"), contact: "Jamie" });
    const quote = await createQuote({
      company: client.name,
      contact: "Jamie",
      users: 6,
      durationMonths: 1,
      services: QUOTE_SERVICES,
      clientId: client.id,
    });

    const res = await req(quote.id);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.clientId).toBe(client.id);
    expect(body.invoiceNumber).toMatch(/^IN-\d{4,}$/);

    const activity = await prisma.activityLog.findFirst({
      where: { refId: quote.id, kind: "quote_accepted" },
    });
    expect(activity?.actor).toBe("test@greyline.test");
  });
});
