// @vitest-environment node
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { createInvoice, listInvoices, getInvoice } from "@/lib/repos/invoices";
import { createQuote } from "@/lib/repos/quotes";
import { createClient } from "@/lib/repos/clients";
import { QUOTE_SERVICES } from "@/lib/quotes/catalog";

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function makeQuoteAndClient(users = 10) {
  const client = await createClient({ name: uniq("Repo Invoice Client"), contact: "Jane" });
  const quote = await createQuote({
    company: uniq("Repo Invoice Co"),
    contact: "Jane",
    users,
    durationMonths: 12,
    services: QUOTE_SERVICES,
    clientId: client.id,
  });
  return { client, quote };
}

describe("createInvoice", () => {
  it("allocates an IN-#### number and recomputes totals server-side", async () => {
    const { client, quote } = await makeQuoteAndClient(10);

    const invoice = await prisma.$transaction((tx) =>
      createInvoice(tx, {
        quote: {
          id: quote.id,
          company: quote.company,
          contact: quote.contact,
          email: quote.email,
          users: quote.users,
          services: quote.services,
        },
        clientId: client.id,
      }),
    );

    expect(invoice.number).toMatch(/^IN-\d{4,}$/);
    expect(typeof invoice.subtotal).toBe("number");
    expect(typeof invoice.vat).toBe("number");
    expect(typeof invoice.total).toBe("number");
    // 3 default-on services (180+120+150) * 10 users = 4500; vat 675; total 5175.
    expect(invoice.subtotal).toBe(4500);
    expect(invoice.vat).toBe(675);
    expect(invoice.total).toBe(5175);
    expect(invoice.status).toBe("sent");
    expect(invoice.clientId).toBe(client.id);
    expect(invoice.quoteId).toBe(quote.id);
  });

  it("allocates sequential numbers across creates", async () => {
    const first = await makeQuoteAndClient(5);
    const firstInvoice = await prisma.$transaction((tx) =>
      createInvoice(tx, {
        quote: {
          id: first.quote.id,
          company: first.quote.company,
          contact: first.quote.contact,
          email: first.quote.email,
          users: first.quote.users,
          services: first.quote.services,
        },
        clientId: first.client.id,
      }),
    );

    const second = await makeQuoteAndClient(5);
    const secondInvoice = await prisma.$transaction((tx) =>
      createInvoice(tx, {
        quote: {
          id: second.quote.id,
          company: second.quote.company,
          contact: second.quote.contact,
          email: second.quote.email,
          users: second.quote.users,
          services: second.quote.services,
        },
        clientId: second.client.id,
      }),
    );

    const firstNum = parseInt(firstInvoice.number.replace("IN-", ""), 10);
    const secondNum = parseInt(secondInvoice.number.replace("IN-", ""), 10);
    expect(secondNum).toBeGreaterThan(firstNum);
  });

  it("sets dueAt to issuedAt + 14 days", async () => {
    const { client, quote } = await makeQuoteAndClient(2);
    const invoice = await prisma.$transaction((tx) =>
      createInvoice(tx, {
        quote: {
          id: quote.id,
          company: quote.company,
          contact: quote.contact,
          email: quote.email,
          users: quote.users,
          services: quote.services,
        },
        clientId: client.id,
      }),
    );

    const deltaMs = invoice.dueAt.getTime() - invoice.issuedAt.getTime();
    expect(deltaMs).toBe(14 * 24 * 60 * 60 * 1000);
  });

  it("lineItems Json round-trips as an array of service records", async () => {
    const { client, quote } = await makeQuoteAndClient(3);
    const invoice = await prisma.$transaction((tx) =>
      createInvoice(tx, {
        quote: {
          id: quote.id,
          company: quote.company,
          contact: quote.contact,
          email: quote.email,
          users: quote.users,
          services: quote.services,
        },
        clientId: client.id,
      }),
    );

    expect(Array.isArray(invoice.lineItems)).toBe(true);
    expect(invoice.lineItems).toHaveLength(quote.services.length);
    expect(invoice.lineItems[0]).toMatchObject({ key: "helpdesk", ppu: 180, on: true });
  });
});

describe("listInvoices / getInvoice", () => {
  it("round-trips a created invoice through get and list", async () => {
    const { client, quote } = await makeQuoteAndClient(4);
    const created = await prisma.$transaction((tx) =>
      createInvoice(tx, {
        quote: {
          id: quote.id,
          company: quote.company,
          contact: quote.contact,
          email: quote.email,
          users: quote.users,
          services: quote.services,
        },
        clientId: client.id,
      }),
    );

    const fetched = await getInvoice(created.id);
    expect(fetched?.number).toBe(created.number);
    expect(fetched?.total).toBe(created.total);

    const all = await listInvoices();
    expect(all.some((i) => i.id === created.id)).toBe(true);
  });

  it("getInvoice returns null for an unknown id", async () => {
    const result = await getInvoice("nonexistent-id");
    expect(result).toBeNull();
  });
});
