"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/ui/page-head";
import { Seg } from "@/components/ui/seg";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { useLeads } from "@/components/leads/use-leads";
import { LeadRow, LEAD_GRID_COLUMNS } from "@/components/leads/lead-row";
import { LeadDrawer } from "@/components/leads/lead-drawer";
import { SOURCE_FILTERS, type SourceFilterKey } from "@/components/leads/lead-labels";
import type { LeadApi } from "@/lib/repos/leads";

const COLUMN_HEADERS = ["Lead", "Source", "Enquiry", "Score", "Status", "Received"];

export function LeadsView({
  onQualify,
  initialData,
  initialSelectedId,
}: {
  onQualify?: (lead: LeadApi) => void;
  initialData?: LeadApi[];
  initialSelectedId?: string | null;
}) {
  const { leads, loading, refresh } = useLeads(initialData);
  const [filter, setFilter] = useState<SourceFilterKey>("all");
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId ?? null);

  const shown = useMemo(
    () => (filter === "all" ? leads : leads.filter((l) => l.source === filter)),
    [leads, filter],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: leads.length };
    for (const l of leads) c[l.source] = (c[l.source] ?? 0) + 1;
    return c;
  }, [leads]);

  // Re-open the drawer when a search deep-link changes the target lead while
  // we're already on this page (server re-renders the page with a new
  // initialSelectedId, but our selectedId state was only seeded once at mount).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initialSelectedId) setSelectedId(initialSelectedId);
  }, [initialSelectedId]);

  // Resolve against the full list, not the filtered `shown`, so a deep-linked
  // lead still opens even when the current source filter would hide its row.
  const selected = leads.find((l) => l.id === selectedId) ?? null;

  async function handleDisqualify(lead: LeadApi) {
    const res = await fetch(`/api/leads/${lead.id}/disqualify`, { method: "POST" });
    if (!res.ok) {
      toast.error("Could not disqualify lead");
      return;
    }
    toast.success("Lead disqualified");
    await refresh();
  }

  async function handleDelete(lead: LeadApi) {
    const res = await fetch(`/api/leads/${lead.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error(res.status === 404 ? "This lead no longer exists" : "Could not delete lead");
      await refresh();
      return;
    }
    toast.success("Lead deleted");
    setSelectedId(null);
    await refresh();
  }

  async function handleQualify(lead: LeadApi) {
    const res = await fetch(`/api/leads/${lead.id}/qualify`, { method: "POST" });
    if (!res.ok) {
      toast.error("Could not qualify lead");
      return;
    }
    toast.success("Qualified — now a potential client");
    await refresh();
    onQualify?.(lead);
  }

  async function handleApproveReply(replyId: string, text?: string) {
    const res = await fetch(`/api/replies/${replyId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(text === undefined ? { action: "approve" } : { action: "approve", text }),
    });
    if (!res.ok) {
      if (res.status === 502) toast.error("Could not send reply — try again");
      else if (res.status === 409) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        toast.error(body?.error === "lead_disqualified" ? "This lead was disqualified" : "This reply was already handled");
      } else toast.error("Could not approve reply");
      await refresh();
      return null;
    }
    const data = (await res.json()) as { manualSend: boolean; text: string };
    toast.success(data.manualSend ? "Reply approved — copy it across to WhatsApp" : "Reply sent");
    await refresh();
    return data;
  }

  async function handleRejectReply(replyId: string) {
    const res = await fetch(`/api/replies/${replyId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "reject" }),
    });
    if (!res.ok) {
      toast.error(res.status === 409 ? "This reply was already handled" : "Could not reject reply");
      await refresh();
      return false;
    }
    toast.success("Reply rejected");
    await refresh();
    return true;
  }

  async function handleMarkSentExternally(replyId: string) {
    const res = await fetch(`/api/replies/${replyId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "mark_sent_externally" }),
    });
    if (!res.ok) {
      toast.error(res.status === 409 ? "This reply was already handled" : "Could not mark the reply");
      await refresh();
      return false;
    }
    toast.success("Marked as replied outside the CRM");
    await refresh();
    return true;
  }

  return (
    <div>
      <PageHead
        kicker="Pipeline · qualifying"
        title="Leads"
        actions={
          <Seg
            items={SOURCE_FILTERS.map((f) => ({ key: f.key, label: f.label, count: counts[f.key] ?? 0 }))}
            activeKey={filter}
            onChange={(key) => setFilter(key as SourceFilterKey)}
          />
        }
      />

      <div className="flex items-stretch gap-4" style={{ height: "calc(100vh - 210px)", minHeight: 420 }}>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex flex-1 flex-col overflow-x-auto">
            <div
              className="grid gap-[10px] border-b border-border bg-[#f8f8fa] px-4 py-[9px]"
              style={{ gridTemplateColumns: LEAD_GRID_COLUMNS, minWidth: 640 }}
            >
              {COLUMN_HEADERS.map((c, i) => (
                <div
                  key={c}
                  className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#7a7a80]"
                  style={{ textAlign: i === COLUMN_HEADERS.length - 1 ? "right" : "left" }}
                >
                  {c}
                </div>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto">
              {loading ? (
                <SkeletonRows count={6} height={62} avatar />
              ) : shown.length === 0 ? (
                leads.length === 0 ? (
                  <EmptyState kicker="No leads" title="No leads yet" description="They'll appear here as enquiries arrive." />
                ) : (
                  <EmptyState kicker="No matches" title="No leads match this filter" description="Try a different source." />
                )
              ) : (
                shown.map((lead) => (
                  <LeadRow
                    key={lead.id}
                    lead={lead}
                    selected={lead.id === selectedId}
                    onOpen={() => setSelectedId(lead.id)}
                  />
                ))
              )}
            </div>
          </div>
          <div className="border-t border-border px-4 py-[9px] font-mono text-[10.5px] tracking-[0.04em] text-[#7a7a80]">
            {shown.length} enquiries · sources: Meta lead ads webhook · Google Ads · website form · WhatsApp inbox
          </div>
        </div>

        <LeadDrawer
          key={selected?.id ?? "none"}
          lead={selected}
          onClose={() => setSelectedId(null)}
          onDisqualify={handleDisqualify}
          onDelete={handleDelete}
          onQualify={handleQualify}
          onApproveReply={handleApproveReply}
          onRejectReply={handleRejectReply}
          onMarkSentExternally={handleMarkSentExternally}
        />
      </div>
    </div>
  );
}
