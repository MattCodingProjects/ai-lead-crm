import { describe, it, expect } from "vitest";
import { computeQuote } from "@/lib/quotes/totals";

describe("computeQuote", () => {
  it("sums on-services * ppu * users and adds 15% VAT, rounded", () => {
    const services = [
      { key: "helpdesk", ppu: 180, on: true },
      { key: "monitor", ppu: 120, on: true },
      { key: "security", ppu: 150, on: true },
    ];
    expect(computeQuote(services, 10)).toEqual({ subtotal: 4500, vat: 675, total: 5175 });
  });

  it("returns zeros for 0 users", () => {
    const services = [
      { key: "helpdesk", ppu: 180, on: true },
      { key: "monitor", ppu: 120, on: true },
    ];
    expect(computeQuote(services, 0)).toEqual({ subtotal: 0, vat: 0, total: 0 });
  });

  it("returns zeros when every service is off", () => {
    const services = [
      { key: "helpdesk", ppu: 180, on: false },
      { key: "monitor", ppu: 120, on: false },
    ];
    expect(computeQuote(services, 10)).toEqual({ subtotal: 0, vat: 0, total: 0 });
  });

  it("ignores negative user counts (floors at 0)", () => {
    const services = [{ key: "helpdesk", ppu: 180, on: true }];
    expect(computeQuote(services, -5)).toEqual({ subtotal: 0, vat: 0, total: 0 });
  });
});
