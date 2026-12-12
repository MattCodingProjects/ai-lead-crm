import type { CSSProperties } from "react";
import clsx from "clsx";

export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div className={clsx("animate-pulse rounded-[5px] bg-[#ececef]", className)} style={style} />;
}

// Placeholder rows for a table/list mid-fetch, sized to roughly match the
// row heights of the grids they stand in for (lead-row, client-row, etc.).
export function SkeletonRows({
  count = 5,
  height = 58,
  avatar = false,
}: {
  count?: number;
  height?: number;
  avatar?: boolean;
}) {
  return (
    <div role="status" aria-label="Loading" aria-live="polite">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={clsx(
            "flex items-center gap-[10px] px-4",
            i === count - 1 ? "" : "border-b border-border",
          )}
          style={{ height }}
        >
          {avatar && <Skeleton className="h-[30px] w-[30px] flex-shrink-0 rounded-full" />}
          <div className="flex min-w-0 flex-1 flex-col gap-[7px]">
            <Skeleton className="h-[11px] w-[42%]" />
            <Skeleton className="h-[9px] w-[24%]" />
          </div>
        </div>
      ))}
    </div>
  );
}
