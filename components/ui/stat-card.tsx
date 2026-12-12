import type { ReactNode } from "react";
import { MonoLabel } from "@/components/ui/mono-label";

export function StatCard({
  label,
  icon,
  figure,
  sub,
  accent,
}: {
  label: string;
  icon?: ReactNode;
  figure: ReactNode;
  sub?: ReactNode;
  accent?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-[10px] border border-border bg-white px-5 py-[18px] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="flex items-start justify-between">
        <MonoLabel>{label}</MonoLabel>
        {icon && <span className="text-[#c8c8ce]">{icon}</span>}
      </div>
      <div
        className="mt-[10px] font-serif text-[38px] leading-[1.05] tracking-[-0.01em]"
        style={{ color: accent ?? "#1d1d1f" }}
      >
        {figure}
      </div>
      {sub && <div className="mt-[6px] font-sans text-[12.5px] text-[#7a7a80]">{sub}</div>}
    </div>
  );
}
