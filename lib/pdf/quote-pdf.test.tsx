// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { QuotePdf } from "@/lib/pdf/quote-pdf";
import type { QuoteApi } from "@/lib/repos/quotes";

const quote: QuoteApi = {
  id: "q1",
  number: "Q-1001",
  leadId: null,
  clientId: null,
  company: "Acme",
  contact: "Jane",
  email: "jane@acme.co",
  users: 10,
  durationMonths: 12,
  services: [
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
  status: "draft",
  createdAt: new Date("2026-07-13T00:00:00.000Z"),
  updatedAt: new Date("2026-07-13T00:00:00.000Z"),
};

describe("QuotePdf", () => {
  it("renders a real PDF for a full quote", async () => {
    const buf = await renderToBuffer(createElement(QuotePdf, { quote }) as unknown as ReactElement<DocumentProps>);
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("renders with no active services", async () => {
    const empty = { ...quote, services: quote.services.map((svc) => ({ ...svc, on: false })) };
    const buf = await renderToBuffer(
      createElement(QuotePdf, { quote: empty }) as unknown as ReactElement<DocumentProps>,
    );
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
