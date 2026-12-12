"use client";

import { Avatar } from "@/components/ui/avatar";
import { ConfBar } from "@/components/ui/conf-bar";
import { SourceChip } from "@/components/ui/source-chip";
import { StatusPill } from "@/components/ui/status-pill";
import { relTime } from "@/lib/format";
import { sourceLabel, statusLabel } from "@/components/leads/lead-labels";
import type { LeadApi } from "@/lib/repos/leads";

export const LEAD_GRID_COLUMNS = "190px 96px 1fr 92px 96px 74px";

export function LeadRow({
  lead,
  selected,
  onOpen,
}: {
  lead: LeadApi;
  selected: boolean;
  onOpen: () => void;
}) {
  return (
    <div
      onClick={onOpen}
      className={
        "grid cursor-pointer items-center gap-[10px] border-b border-border px-4 py-[13px] transition-colors " +
        (selected ? "bg-bar-050" : "bg-white hover:bg-[#f8f8fa]")
      }
      style={{ gridTemplateColumns: LEAD_GRID_COLUMNS, minWidth: 640 }}
    >
      <div className="flex min-w-0 items-center gap-[10px]">
        <Avatar name={lead.name} size="sm" />
        <div className="min-w-0">
          <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[13.5px] font-semibold text-[#1d1d1f]">
            {lead.name}
          </div>
          <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[11.5px] text-[#7a7a80]">
            {lead.company}
          </div>
        </div>
      </div>
      <SourceChip source={sourceLabel(lead.source)} />
      <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px] text-[#3a3a3f]">
        {lead.message}
      </div>
      {lead.score == null ? (
        <span className="font-mono text-[11.5px] text-[#c8c8ce]">—</span>
      ) : (
        <ConfBar value={lead.score} width={48} />
      )}
      <StatusPill status={statusLabel(lead.status)} />
      <div className="whitespace-nowrap text-right font-mono text-[10.5px] text-[#a8a8ae]">
        {relTime(lead.createdAt)}
      </div>
    </div>
  );
}
