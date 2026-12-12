import type { ReactNode } from "react";
import { MonoLabel } from "@/components/ui/mono-label";

export function PageHead({
  kicker,
  title,
  accentWord,
  actions,
}: {
  kicker?: string;
  title: string;
  accentWord?: string;
  actions?: ReactNode;
}) {
  const parts = accentWord ? title.split(accentWord) : [title];

  return (
    <div className="mb-[22px] flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {kicker && (
          <MonoLabel className="mb-2 flex items-center gap-[10px]">
            <span className="inline-block h-px w-5 bg-[#86868b]" />
            {kicker}
          </MonoLabel>
        )}
        <h2 className="m-0 font-serif text-[32px] font-normal tracking-[-0.02em] text-[#1d1d1f]">
          {accentWord
            ? parts.reduce<ReactNode[]>((acc, part, i) => {
                if (i > 0) {
                  acc.push(
                    <em key={`accent-${i}`} className="text-blue-600 italic">
                      {accentWord}
                    </em>,
                  );
                }
                acc.push(part);
                return acc;
              }, [])
            : title}
        </h2>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-[10px]">{actions}</div>}
    </div>
  );
}
