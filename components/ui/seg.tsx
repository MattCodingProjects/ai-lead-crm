"use client";

export type SegItem = {
  key: string;
  label: string;
  count?: number;
};

export function Seg({
  items,
  activeKey,
  onChange,
}: {
  items: SegItem[];
  activeKey: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="inline-flex gap-[2px] rounded-[9px] bg-[#e0e0e4] p-[3px]">
      {items.map((it) => {
        const active = it.key === activeKey;
        return (
          <button
            key={it.key}
            type="button"
            onClick={() => onChange(it.key)}
            className={
              "inline-flex items-center gap-[6px] rounded-[7px] px-[14px] py-[6px] font-sans text-[13px] transition-colors " +
              (active
                ? "bg-white text-[#1d1d1f] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                : "bg-transparent text-[#7a7a80] font-medium")
            }
          >
            {it.label}
            {it.count != null && (
              <span
                className={
                  "font-mono text-[10.5px] " +
                  (active ? "text-blue-600" : "text-[#c8c8ce]")
                }
              >
                {it.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
