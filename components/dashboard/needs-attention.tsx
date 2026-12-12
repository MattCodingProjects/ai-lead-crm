import { Avatar } from "@/components/ui/avatar";
import { ConfBar } from "@/components/ui/conf-bar";
import { MonoLabel } from "@/components/ui/mono-label";
import { SourceChip } from "@/components/ui/source-chip";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { sourceLabel } from "@/components/leads/lead-labels";
import type { NeedsAttentionRow } from "@/lib/dashboard";

export function NeedsAttention({
  rows,
  loading,
  onOpenLeads,
}: {
  rows: NeedsAttentionRow[];
  loading?: boolean;
  onOpenLeads: () => void;
}) {
  return (
    <div className="rounded-[10px] border border-border bg-white px-5 py-[18px] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="mb-[14px] flex items-center justify-between">
        <MonoLabel>Needs attention</MonoLabel>
        <button
          type="button"
          onClick={onOpenLeads}
          className="border-0 bg-transparent p-0 font-sans text-[12.5px] font-medium text-blue-600"
        >
          Open leads →
        </button>
      </div>
      {loading ? (
        <SkeletonRows count={3} height={54} avatar />
      ) : rows.length === 0 ? (
        <EmptyState kicker="All clear" title="Nothing needs attention" description="New leads show up here first." />
      ) : (
        <div className="flex flex-col">
          {rows.map((r, i) => (
            <div
              key={r.id}
              data-testid="attention-row"
              className={"flex items-center gap-3 py-[11px] " + (i ? "border-t border-border" : "")}
            >
              <Avatar name={r.name} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[13.5px] font-semibold text-[#1d1d1f]">
                  {r.name} <span className="font-normal text-[#7a7a80]">· {r.company ?? "—"}</span>
                </div>
                <div className="mt-[2px] overflow-hidden text-ellipsis whitespace-nowrap text-xs text-[#7a7a80]">
                  {r.message}
                </div>
              </div>
              <SourceChip source={sourceLabel(r.source)} />
              {r.score == null ? (
                <span className="font-mono text-[11.5px] text-[#c8c8ce]">—</span>
              ) : (
                <ConfBar value={r.score} width={54} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
