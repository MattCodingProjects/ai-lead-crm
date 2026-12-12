"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Calendar, Check, Download, FileText, Shield, Trash2, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { MonoLabel } from "@/components/ui/mono-label";
import { PageHead } from "@/components/ui/page-head";
import { Seg } from "@/components/ui/seg";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { fmtR } from "@/lib/format";
import { useClients } from "@/components/clients/use-clients";
import type { ClientApi } from "@/lib/repos/clients";
import type { ClientStage } from "@prisma/client";

const GRID_COLUMNS = "1.6fr 1fr 84px 150px 110px 1.2fr 56px";

const SEG_META: Record<ClientStage, { label: string; blurb: string; statLabel: string }> = {
  current: {
    label: "Current",
    blurb: "Active retainers — monitored, supported, invoiced monthly.",
    statLabel: "Retainer MRR",
  },
  future: {
    label: "Future",
    blurb: "Signed or accepted — onboarding scheduled, first invoice pending.",
    statLabel: "Committed MRR",
  },
  potential: {
    label: "Potential",
    blurb: "Qualified leads and open quotes — the pipeline to close.",
    statLabel: "Pipeline MRR",
  },
};

const SEGMENTS: ClientStage[] = ["current", "future", "potential"];

function TierChip({ tier }: { tier: ClientApi["tier"] }) {
  const secure = tier === "secure";
  return (
    <span
      className={
        "inline-flex items-center gap-[5px] whitespace-nowrap rounded-md px-[9px] py-[2px] font-sans text-[11.5px] font-medium " +
        (secure ? "bg-bar-050 text-navy-600" : "bg-[#f4f4f6] text-[#4a4a4f]")
      }
    >
      {secure && <Shield size={11} strokeWidth={2.2} />}
      {secure ? "Secure" : "Core"}
    </span>
  );
}

function HealthDot({ value }: { value: number | null }) {
  if (value == null) return <span className="font-mono text-[11px] text-[#c8c8ce]">—</span>;
  const tone = value >= 95 ? "bg-good" : value >= 85 ? "bg-warn" : "bg-bad";
  return (
    <span className="inline-flex items-center gap-[7px]">
      <span className={`h-[7px] w-[7px] rounded-full ${tone}`} />
      <span className="font-mono text-[11.5px] tabular-nums text-[#1d1d1f]">{value}%</span>
    </span>
  );
}

function ClientRow({
  client,
  seg,
  last,
  onDelete,
}: {
  client: ClientApi;
  seg: ClientStage;
  last: boolean;
  onDelete: (client: ClientApi) => void | Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleConfirmDelete() {
    setBusy(true);
    try {
      await onDelete(client);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div
      className={
        "grid items-center gap-3 px-[18px] py-[13px] transition-colors hover:bg-[#f8f8fa] " +
        (last ? "" : "border-b border-border")
      }
      style={{ gridTemplateColumns: GRID_COLUMNS, minWidth: 900 }}
    >
      <div className="flex min-w-0 items-center gap-[10px]">
        <Avatar name={client.name} size="sm" />
        <div className="min-w-0">
          <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[13.5px] font-semibold text-[#1d1d1f]">
            {client.name}
          </div>
          <div className="mt-[2px] overflow-hidden text-ellipsis whitespace-nowrap font-mono text-[10px] text-[#c8c8ce]">
            {client.sinceLabel ?? "—"} · {fmtR(client.mrr)}/mo
          </div>
        </div>
      </div>
      <div className="text-[13px] text-[#3a3a3f]">{client.contact}</div>
      <div className="font-mono text-[12px] tabular-nums text-[#1d1d1f]">{client.users}</div>
      <div>
        <TierChip tier={client.tier} />
      </div>
      <div>
        {seg === "current" ? (
          <HealthDot value={client.healthPct} />
        ) : (
          <span className="text-[12px] text-[#7a7a80]">{client.sinceLabel ?? "—"}</span>
        )}
      </div>
      <div className="flex items-center gap-[7px] text-[12.5px] text-[#3a3a3f]">
        <span className="inline-flex text-[#c8c8ce]">
          <Calendar size={13} strokeWidth={1.9} />
        </span>
        <span className="overflow-hidden text-ellipsis whitespace-nowrap">{client.nextAction ?? "—"}</span>
      </div>
      <div className="flex items-center justify-end gap-1">
        {confirming ? (
          <>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={busy}
              aria-label={`Confirm delete ${client.name}`}
              className="rounded p-1 text-[#c22020] hover:bg-[rgba(200,32,32,0.08)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-50"
            >
              <Check size={14} strokeWidth={2.1} />
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={busy}
              aria-label="Cancel delete"
              className="rounded p-1 text-[#7a7a80] hover:bg-[#f0f0f2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-50"
            >
              <X size={14} strokeWidth={2.1} />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Delete ${client.name}`}
            className="rounded p-1 text-[#c8c8ce] hover:bg-[rgba(200,32,32,0.08)] hover:text-[#c22020] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            <Trash2 size={14} strokeWidth={1.9} />
          </button>
        )}
      </div>
    </div>
  );
}

export function ClientsView() {
  const router = useRouter();
  const { clients, loading, refresh } = useClients();
  const [seg, setSeg] = useState<ClientStage>("current");

  const bySeg = useMemo(() => {
    const m: Record<ClientStage, ClientApi[]> = { current: [], future: [], potential: [] };
    for (const c of clients) m[c.stage].push(c);
    return m;
  }, [clients]);

  const rows = bySeg[seg];
  const meta = SEG_META[seg];
  const mrrSum = rows.reduce((sum, c) => sum + c.mrr, 0);

  async function handleDeleteClient(client: ClientApi) {
    const res = await fetch(`/api/clients/${client.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error(res.status === 404 ? "This client no longer exists" : "Could not delete client");
      await refresh();
      return;
    }
    toast.success("Client deleted");
    await refresh();
  }

  return (
    <div>
      <PageHead
        kicker="Pipeline · relationships"
        title="Clients"
        actions={
          <>
            <Button variant="outline">
              <Download size={15} /> Export
            </Button>
            <Button variant="navy" onClick={() => router.push("/quotes")}>
              <FileText size={15} /> New quote
            </Button>
          </>
        }
      />

      <div className="mb-4 flex items-center justify-between gap-4">
        <Seg
          items={SEGMENTS.map((key) => ({ key, label: SEG_META[key].label, count: bySeg[key].length }))}
          activeKey={seg}
          onChange={(key) => setSeg(key as ClientStage)}
        />
        <div className="flex items-baseline gap-[10px]">
          <MonoLabel>{meta.statLabel}</MonoLabel>
          <span className="font-serif text-[26px] text-[#1d1d1f]">{fmtR(mrrSum)}</span>
          <span className="font-mono text-[10.5px] text-[#c8c8ce]">/mo</span>
        </div>
      </div>

      <div className="mb-[14px] font-sans text-[13.5px] font-light text-[#7a7a80]">{meta.blurb}</div>

      <div className="overflow-auto rounded-xl border border-border bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div
          className="grid gap-3 border-b border-border bg-[#f8f8fa] px-[18px] py-[9px]"
          style={{ gridTemplateColumns: GRID_COLUMNS, minWidth: 900 }}
        >
          {["Client", "Contact", "Users", "Tier", seg === "current" ? "Health" : "Stage", "Next", ""].map((c, i) => (
            <div key={i} className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#7a7a80]">
              {c}
            </div>
          ))}
        </div>
        {loading ? (
          <SkeletonRows count={5} height={64} avatar />
        ) : rows.length === 0 ? (
          <EmptyState
            kicker="No clients"
            title="No clients yet"
            description="They'll appear here once a lead is qualified or a quote is accepted."
          />
        ) : (
          rows.map((client, i) => (
            <ClientRow
              key={client.id}
              client={client}
              seg={seg}
              last={i === rows.length - 1}
              onDelete={handleDeleteClient}
            />
          ))
        )}
      </div>
    </div>
  );
}
