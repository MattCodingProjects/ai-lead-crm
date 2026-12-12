import { MonoLabel } from "@/components/ui/mono-label";
import { Skeleton } from "@/components/ui/skeleton";
import type { InflowBucket } from "@/lib/dashboard";

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-[5px] font-mono text-[10px] text-[#7a7a80]">
      <span className="h-2 w-2 rounded-sm" style={{ background: color }} />
      {label}
    </span>
  );
}

export function InflowChart({ data, loading }: { data: InflowBucket[]; loading?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.meta + d.google + d.site));

  return (
    <div className="rounded-[10px] border border-border bg-white px-5 py-[18px] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="mb-1 flex items-center justify-between">
        <MonoLabel>Lead inflow · last 14 days</MonoLabel>
        <div className="flex gap-[14px]">
          <Legend color="#0866ff" label="META ADS" />
          <Legend color="#4285F4" label="GOOGLE" />
          <Legend color="var(--navy-600)" label="WEBSITE" />
        </div>
      </div>

      {loading ? (
        <div className="mt-[14px] flex h-[120px] items-end gap-[7px]">
          {Array.from({ length: 14 }).map((_, i) => (
            <Skeleton key={i} className="h-full flex-1" style={{ opacity: 0.3 + (i % 5) * 0.1 }} />
          ))}
        </div>
      ) : (
        <>
          <div className="mt-[14px] flex h-[120px] items-end gap-[7px]" data-testid="inflow-bars">
            {data.map((d, i) => (
              <div
                key={i}
                className="flex h-full flex-1 flex-col items-stretch justify-end gap-[2px]"
                title={`Day ${d.d}: ${d.meta} Meta · ${d.google} Google · ${d.site} website`}
                data-testid="inflow-bar"
              >
                <div
                  className="rounded-t-[3px] bg-[#0866ff]"
                  style={{ height: `${(d.meta / max) * 100}%`, opacity: 0.85, minHeight: d.meta ? 3 : 0 }}
                />
                <div
                  className="rounded-[2px] bg-[#4285F4]"
                  style={{ height: `${(d.google / max) * 100}%`, opacity: 0.85, minHeight: d.google ? 3 : 0 }}
                />
                <div
                  className="rounded-[2px] bg-navy-600"
                  style={{ height: `${(d.site / max) * 100}%`, minHeight: d.site ? 3 : 0 }}
                />
              </div>
            ))}
          </div>

          <div className="mt-2 flex gap-[7px]">
            {data.map((d, i) => (
              <div key={i} className="flex-1 text-center font-mono text-[8.5px] text-[#c8c8ce]">
                {d.d}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
