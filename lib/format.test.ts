import { describe, expect, it } from "vitest";
import { fmtR, fmtDate, relTime } from "@/lib/format";

describe("fmtR", () => {
  it("formats a whole rand amount with thousands separators", () => {
    expect(fmtR(21000)).toBe("R 21,000");
  });

  it("formats zero", () => {
    expect(fmtR(0)).toBe("R 0");
  });
});

describe("fmtDate", () => {
  it("formats a Date as 'd MMMM yyyy'", () => {
    expect(fmtDate(new Date(2026, 6, 13))).toBe("13 July 2026");
  });

  it("formats a date-only string without shifting a day in negative-UTC-offset zones", () => {
    // "2026-07-13" parses as UTC midnight per the Date spec; naively formatting
    // that in a local zone behind UTC (e.g. America/*) would render "12 July 2026".
    // fmtDate must treat date-only strings as local midnight instead.
    expect(fmtDate("2026-07-13")).toBe("13 July 2026");
  });
});

describe("relTime", () => {
  const now = new Date("2026-07-13T12:00:00Z");

  it("shows minutes ago for < 1 hour", () => {
    const d = new Date(now.getTime() - 9 * 60 * 1000);
    expect(relTime(d, now)).toBe("9 min ago");
  });

  it("shows hours ago for < 24 hours", () => {
    const d = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    expect(relTime(d, now)).toBe("2 h ago");
  });

  it("shows 'yesterday' for 24-48 hours", () => {
    const d = new Date(now.getTime() - 26 * 60 * 60 * 1000);
    expect(relTime(d, now)).toBe("yesterday");
  });

  it("falls back to fmtDate beyond 48 hours", () => {
    const d = new Date(now.getTime() - 9 * 24 * 60 * 60 * 1000);
    expect(relTime(d, now)).toBe(fmtDate(d));
  });
});
