export type QuoteServiceInput = { key: string; ppu: number; on: boolean };

export type QuoteTotals = { subtotal: number; vat: number; total: number };

export function computeQuote(services: QuoteServiceInput[], users: number): QuoteTotals {
  const n = Math.max(users, 0);
  const subtotal = services.reduce((sum, s) => sum + (s.on ? s.ppu * n : 0), 0);
  const vat = Math.round(subtotal * 0.15);
  return { subtotal, vat, total: subtotal + vat };
}
