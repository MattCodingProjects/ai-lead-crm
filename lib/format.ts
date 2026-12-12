import { format } from "date-fns";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// Date-only strings ("2026-07-13") parse as UTC midnight per the Date spec,
// which formats as the previous day in any negative-UTC-offset local zone.
// Treat them as local midnight instead so fmtDate/relTime are zone-stable.
function toDate(d: Date | string): Date {
  if (typeof d === "string") {
    return new Date(DATE_ONLY.test(d) ? `${d}T00:00:00` : d);
  }
  return d;
}

export function fmtR(n: number): string {
  return "R " + Math.round(n).toLocaleString("en-US");
}

export function fmtDate(d: Date | string): string {
  return format(toDate(d), "d MMMM yyyy");
}

export function relTime(d: Date | string, now: Date = new Date()): string {
  const date = toDate(d);
  const ms = now.getTime() - date.getTime();
  const minutes = ms / (60 * 1000);
  const hours = ms / (60 * 60 * 1000);

  if (hours < 1) return `${Math.round(minutes)} min ago`;
  if (hours < 24) return `${Math.round(hours)} h ago`;
  if (hours < 48) return "yesterday";
  return fmtDate(date);
}
