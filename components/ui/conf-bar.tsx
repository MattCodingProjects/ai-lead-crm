export function ConfBar({
  value,
  width = 92,
  showLabel = true,
}: {
  value: number;
  width?: number;
  showLabel?: boolean;
}) {
  const tone = value >= 90 ? "var(--good)" : value >= 70 ? "var(--blue-500)" : "var(--warn)";
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="h-[3px] flex-shrink-0 overflow-hidden rounded bg-[#e0e0e4]"
        style={{ width }}
      >
        <span
          className="block h-full rounded"
          style={{ width: `${value}%`, background: tone }}
        />
      </span>
      {showLabel && (
        <span className="font-mono text-[11.5px] tabular-nums text-ink">{value}%</span>
      )}
    </span>
  );
}
