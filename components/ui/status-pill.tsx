export type LeadStatusValue =
  | "New"
  | "Reviewing"
  | "AI replied"
  | "Qualified"
  | "Quoted"
  | "Disqualified";

const STATUS_MAP: Record<LeadStatusValue, { bg: string; fg: string }> = {
  New: { bg: "var(--bar-050)", fg: "var(--navy-600)" },
  Reviewing: { bg: "#fef3c7", fg: "#b45309" },
  "AI replied": { bg: "rgba(29,168,81,0.10)", fg: "#15803d" },
  Qualified: { bg: "#dcfce7", fg: "#15803d" },
  Quoted: { bg: "#dbeafe", fg: "#1d4ed8" },
  Disqualified: { bg: "#f4f4f6", fg: "#7a7a80" },
};

export function StatusPill({ status }: { status: LeadStatusValue }) {
  const { bg, fg } = STATUS_MAP[status] ?? STATUS_MAP.New;
  return (
    <span
      className="inline-flex whitespace-nowrap rounded-[6px] px-[9px] py-[2px] font-sans text-xs font-medium"
      style={{ background: bg, color: fg }}
    >
      {status}
    </span>
  );
}
