export type QuoteServiceKey = "helpdesk" | "monitor" | "security" | "software" | "onsite";

export type QuoteServiceDef = {
  key: QuoteServiceKey;
  name: string;
  scope: string;
  ppu: number;
  on: boolean;
};

// Verbatim from design/quotes-screen.jsx V2_SERVICES — keys, names, scope
// copy and prices are the contract with the branded proposal.
export const QUOTE_SERVICES: QuoteServiceDef[] = [
  {
    key: "helpdesk",
    name: "AI WhatsApp Helpdesk",
    scope: "24/7 AI-powered helpdesk on WhatsApp; human technicians in the same thread.",
    ppu: 180,
    on: true,
  },
  {
    key: "monitor",
    name: "Greyline Monitor",
    scope: "Proprietary device monitoring with real-time alerts and health diagnostics.",
    ppu: 120,
    on: true,
  },
  {
    key: "security",
    name: "Cybersecurity",
    scope: "Endpoint protection, threat detection and incident response, baselined at onboarding.",
    ppu: 150,
    on: true,
  },
  {
    key: "software",
    name: "Private Software Monitoring",
    scope: "AI diagnostics on business-critical software with client-approved fixes.",
    ppu: 90,
    on: false,
  },
  {
    key: "onsite",
    name: "On-site Support",
    scope: "Technician dispatch under 60 minutes across the Cape Town metro.",
    ppu: 60,
    on: false,
  },
];

export class UnknownServiceKeyError extends Error {
  constructor(public readonly key: string) {
    super(`Unknown quote service key: ${key}`);
    this.name = "UnknownServiceKeyError";
  }
}

// Re-derives name/scope/ppu for every requested service from the catalog —
// the client only ever gets to say which key is `on`. This is what stops a
// crafted authenticated request from minting a branded Q-#### PDF with
// arbitrary prices or copy. Throws on any key not in QUOTE_SERVICES so
// callers can map it to a validation-style 400.
export function resolveQuoteServices<T extends { key: string; on: boolean }>(requested: T[]): QuoteServiceDef[] {
  const byKey = new Map(QUOTE_SERVICES.map((s) => [s.key, s]));
  return requested.map((r) => {
    const def = byKey.get(r.key as QuoteServiceKey);
    if (!def) throw new UnknownServiceKeyError(r.key);
    return { key: def.key, name: def.name, scope: def.scope, ppu: def.ppu, on: r.on };
  });
}

export type Duration = { months: number; label: string };

export const DURATIONS: Duration[] = [
  { months: 1, label: "Monthly" },
  { months: 6, label: "6 Months" },
  { months: 12, label: "12 Months" },
  { months: 24, label: "24 Months" },
];

export function durationLabel(months: number): string {
  return DURATIONS.find((d) => d.months === months)?.label ?? `${months} months`;
}
