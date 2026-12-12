// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { InvoicePdf } from "@/lib/pdf/invoice-pdf";
import type { InvoiceApi } from "@/lib/repos/invoices";

const invoice: InvoiceApi = {
  id: "in1",
  number: "IN-1001",
  clientId: null,
  quoteId: null,
  company: "Acme",
  contact: "Jane",
  email: "jane@acme.co",
  lineItems: [
    {
      key: "helpdesk",
      name: "AI WhatsApp Helpdesk",
      scope: "24/7 AI-powered helpdesk on WhatsApp; human technicians in the same thread.",
      ppu: 180,
      on: true,
    },
    {
      key: "software",
      name: "Private Software Monitoring",
      scope: "AI diagnostics on business-critical software with client-approved fixes.",
      ppu: 90,
      on: false,
    },
  ],
  subtotal: 1800,
  vat: 270,
  total: 2070,
  status: "sent",
  issuedAt: new Date("2026-07-13T00:00:00.000Z"),
  dueAt: new Date("2026-07-27T00:00:00.000Z"),
  createdAt: new Date("2026-07-13T00:00:00.000Z"),
  updatedAt: new Date("2026-07-13T00:00:00.000Z"),
};

describe("InvoicePdf", () => {
  it("renders a real PDF for a full invoice", async () => {
    const buf = await renderToBuffer(
      createElement(InvoicePdf, { invoice }) as unknown as ReactElement<DocumentProps>,
    );
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("renders with no active line items", async () => {
    const empty = { ...invoice, lineItems: invoice.lineItems.map((item) => ({ ...item, on: false })) };
    const buf = await renderToBuffer(
      createElement(InvoicePdf, { invoice: empty }) as unknown as ReactElement<DocumentProps>,
    );
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
