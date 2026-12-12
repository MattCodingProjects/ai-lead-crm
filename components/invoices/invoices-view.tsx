"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check, Download, Trash2, X } from "lucide-react";
import { PageHead } from "@/components/ui/page-head";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { fmtR, fmtDate } from "@/lib/format";
import { useInvoices } from "@/components/invoices/use-invoices";
import type { InvoiceApi } from "@/lib/repos/invoices";

// No design reference for this screen (T9 brief) — laid out app-consistent
// with the Clients/Leads table pattern (rounded card, mono column headers,
// row hover). Flag for design review once a ref exists.
const GRID_COLUMNS = "140px 1.4fr 1fr 110px 1fr 90px 56px";
const COLUMN_HEADERS = ["Number", "Client / company", "Total", "Status", "Issued", "", ""];

const STATUS_MAP: Record<string, { bg: string; fg: string; label: string }> = {
  draft: { bg: "#f4f4f6", fg: "#7a7a80", label: "Draft" },
  sent: { bg: "#dbeafe", fg: "#1d4ed8", label: "Sent" },
  paid: { bg: "#dcfce7", fg: "#15803d", label: "Paid" },
  overdue: { bg: "#fee2e2", fg: "#b91c1c", label: "Overdue" },
};

function InvoiceStatusPill({ status }: { status: string }) {
  const meta = STATUS_MAP[status] ?? { bg: "#f4f4f6", fg: "#7a7a80", label: status };
  return (
    <span
      className="inline-flex w-fit whitespace-nowrap rounded-[6px] px-[9px] py-[2px] font-sans text-xs font-medium"
      style={{ background: meta.bg, color: meta.fg }}
    >
      {meta.label}
    </span>
  );
}

function InvoiceRow({
  invoice,
  last,
  onDelete,
}: {
  invoice: InvoiceApi;
  last: boolean;
  onDelete: (invoice: InvoiceApi) => void | Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleConfirmDelete() {
    setBusy(true);
    try {
      await onDelete(invoice);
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
      style={{ gridTemplateColumns: GRID_COLUMNS, minWidth: 780 }}
    >
      <div className="font-mono text-[12.5px] tabular-nums text-[#1d1d1f]">{invoice.number}</div>
      <div className="min-w-0">
        <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[13.5px] font-semibold text-[#1d1d1f]">
          {invoice.company}
        </div>
        <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[11.5px] text-[#7a7a80]">
          {invoice.contact}
        </div>
      </div>
      <div className="font-mono text-[13px] tabular-nums text-[#1d1d1f]">{fmtR(invoice.total)}</div>
      <InvoiceStatusPill status={invoice.status} />
      <div className="text-[12.5px] text-[#3a3a3f]">{fmtDate(invoice.issuedAt)}</div>
      <button
        type="button"
        onClick={() => window.open(`/api/invoices/${invoice.id}/pdf`, "_blank")}
        className="inline-flex items-center gap-[6px] justify-self-end font-sans text-[12.5px] font-medium text-blue-600 hover:text-[#005c9e]"
      >
        <Download size={14} /> Download
      </button>
      <div className="flex items-center justify-end gap-1">
        {confirming ? (
          <>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={busy}
              aria-label={`Confirm delete ${invoice.number}`}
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
            aria-label={`Delete ${invoice.number}`}
            className="rounded p-1 text-[#c8c8ce] hover:bg-[rgba(200,32,32,0.08)] hover:text-[#c22020] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            <Trash2 size={14} strokeWidth={1.9} />
          </button>
        )}
      </div>
    </div>
  );
}

export function InvoicesView() {
  const { invoices, loading, refresh } = useInvoices();

  async function handleDeleteInvoice(invoice: InvoiceApi) {
    const res = await fetch(`/api/invoices/${invoice.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error(res.status === 404 ? "This invoice no longer exists" : "Could not delete invoice");
      await refresh();
      return;
    }
    toast.success("Invoice deleted");
    await refresh();
  }

  return (
    <div>
      <PageHead kicker="Pipeline · billing" title="Invoices" />

      <div className="overflow-auto rounded-xl border border-border bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div
          className="grid gap-3 border-b border-border bg-[#f8f8fa] px-[18px] py-[9px]"
          style={{ gridTemplateColumns: GRID_COLUMNS, minWidth: 780 }}
        >
          {COLUMN_HEADERS.map((c, i) => (
            <div key={c || `col-${i}`} className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#7a7a80]">
              {c}
            </div>
          ))}
        </div>
        {loading ? (
          <SkeletonRows count={5} height={58} />
        ) : invoices.length === 0 ? (
          <EmptyState kicker="No invoices" title="No invoices yet" description="Accept a quote to create one." />
        ) : (
          invoices.map((invoice, i) => (
            <InvoiceRow
              key={invoice.id}
              invoice={invoice}
              last={i === invoices.length - 1}
              onDelete={handleDeleteInvoice}
            />
          ))
        )}
      </div>
    </div>
  );
}
