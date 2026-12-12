import type { ReactNode } from "react";
import { MonoLabel } from "@/components/ui/mono-label";

export function EmptyState({
  kicker,
  title,
  description,
  icon,
}: {
  kicker?: string;
  title: string;
  description?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-[10px] px-6 py-[52px] text-center">
      {icon && <span className="text-[#c8c8ce]">{icon}</span>}
      {kicker && (
        <MonoLabel className="flex items-center gap-[10px]">
          <span className="inline-block h-px w-5 bg-[#86868b]" />
          {kicker}
        </MonoLabel>
      )}
      <div className="font-serif text-[17px] font-normal text-[#1d1d1f]">{title}</div>
      {description && (
        <div className="max-w-[360px] font-sans text-[13px] leading-[1.55] text-[#7a7a80]">{description}</div>
      )}
    </div>
  );
}
