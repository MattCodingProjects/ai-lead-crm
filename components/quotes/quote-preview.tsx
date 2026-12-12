import clsx from "clsx";
import Image from "next/image";
import { fmtR, fmtDate } from "@/lib/format";
import { durationLabel, type QuoteServiceDef } from "@/lib/quotes/catalog";

export function QuotePreview({
  number,
  company,
  contact,
  users,
  durationMonths,
  services,
  subtotal,
  vat,
  total,
  date,
}: {
  number: string;
  company: string;
  contact: string;
  users: number;
  durationMonths: number;
  services: QuoteServiceDef[];
  subtotal: number;
  vat: number;
  total: number;
  date: Date | string;
}) {
  const active = services.filter((s) => s.on);

  return (
    <div className="overflow-auto rounded-xl bg-[#dde3ea] px-7 py-[26px]">
      <div
        className="mx-auto rounded"
        style={{
          background: "#fff",
          maxWidth: 680,
          minWidth: 560,
          borderRadius: 4,
          boxShadow: "0 4px 24px rgba(0,0,0,0.15), 0 1px 4px rgba(0,0,0,0.08)",
          padding: "44px 48px",
          color: "#1a1a2e",
        }}
      >
        <div
          className="mb-[26px] flex items-start justify-between border-b-2 pb-[22px]"
          style={{ borderColor: "var(--navy-900)" }}
        >
          <div className="flex items-center gap-3">
            <span className="block h-[52px] w-[52px] flex-shrink-0 overflow-hidden rounded-lg">
              <Image
                src="/brand/logo-square.jpeg"
                alt="Greyline"
                width={52}
                height={52}
                className="block h-full w-full object-cover"
              />
            </span>
            <div>
              <div className="text-[18px] font-bold tracking-[-0.01em] text-navy-900">Greyline Group</div>
              <div className="mt-[2px] text-[11px] italic text-[#6b7280]">Managed IT, quietly engineered.</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-blue-500">Proposal</div>
            <div className="mt-[2px] text-[19px] font-bold text-navy-900">{number}</div>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-[18px]">
          <div>
            <div className="mb-[5px] text-[9.5px] font-bold uppercase tracking-[0.09em] text-[#6b7280]">
              Prepared for
            </div>
            <div className="text-[13.5px] font-semibold">{company || "—"}</div>
            <div className="mt-[2px] text-[12.5px] text-[#6b7280]">
              {contact || "—"} · {users || "—"} users
            </div>
          </div>
          <div>
            <div className="mb-[5px] text-[9.5px] font-bold uppercase tracking-[0.09em] text-[#6b7280]">Terms</div>
            <div className="text-[13.5px] font-semibold">{durationLabel(durationMonths)} · valid 14 days</div>
            <div className="mt-[2px] text-[12.5px] text-[#6b7280]">{fmtDate(date)} · Cape Town</div>
          </div>
        </div>

        <div
          className="mb-6 rounded-r-md px-4 py-[13px] text-[12.5px] leading-[1.65] text-[#374151]"
          style={{ background: "#f4f6f9", borderLeft: "3px solid var(--blue-500)" }}
        >
          A complete replacement for your internal IT team — one flat monthly retainer, no per-ticket charges, no
          surprise invoices. Month-to-month after a three-month initial term.
        </div>

        <div className="mb-[10px] text-[10.5px] font-bold uppercase tracking-[0.09em] text-[#6b7280]">
          Monthly services
        </div>
        <table className="mb-5 w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="bg-navy-900 text-white">
              <th className="px-[14px] py-[9px] text-left text-[10px] font-semibold uppercase tracking-[0.05em]">
                Service
              </th>
              <th className="px-[14px] py-[9px] text-left text-[10px] font-semibold uppercase tracking-[0.05em]">
                Scope
              </th>
              <th className="px-[14px] py-[9px] text-right text-[10px] font-semibold uppercase tracking-[0.05em]">
                Monthly
              </th>
            </tr>
          </thead>
          <tbody>
            {active.length === 0 && (
              <tr>
                <td colSpan={3} className="px-[14px] py-[26px] text-center text-[12.5px] italic text-[#6b7280]">
                  Select services on the left to build the proposal.
                </td>
              </tr>
            )}
            {active.map((s, i) => (
              <tr key={s.key} className={clsx("border-b border-[#e2e8f0]", i % 2 ? "bg-[#fafbfc]" : "bg-white")}>
                <td className="whitespace-nowrap px-[14px] py-[11px] font-semibold text-navy-900">{s.name}</td>
                <td className="px-[14px] py-[11px] text-[12px] text-[#6b7280]">{s.scope}</td>
                <td className="whitespace-nowrap px-[14px] py-[11px] text-right font-semibold tabular-nums">
                  {fmtR(s.ppu * users)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mb-2 flex justify-end">
          <div className="min-w-[250px] overflow-hidden rounded-lg border border-[#e2e8f0]">
            <div className="flex justify-between px-[14px] py-[9px] text-[12.5px]">
              <span className="text-[#6b7280]">Subtotal</span>
              <span className="font-semibold tabular-nums">{fmtR(subtotal)}</span>
            </div>
            <div className="flex justify-between border-t border-[#e2e8f0] px-[14px] py-[9px] text-[12.5px]">
              <span className="text-[#6b7280]">VAT (15%)</span>
              <span className="font-semibold tabular-nums">{fmtR(vat)}</span>
            </div>
            <div className="flex items-center justify-between bg-navy-900 px-[14px] py-[10px] text-white">
              <span className="text-[10.5px] uppercase tracking-[0.05em] text-[rgba(255,255,255,0.75)]">
                Total / month
              </span>
              <span className="text-[15px] font-bold tabular-nums">{fmtR(total)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
