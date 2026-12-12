"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Download, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHead } from "@/components/ui/page-head";
import { Skeleton } from "@/components/ui/skeleton";
import { QuoteFormPanel } from "@/components/quotes/quote-form-panel";
import { QuotePreview } from "@/components/quotes/quote-preview";
import { QUOTE_SERVICES, type QuoteServiceDef } from "@/lib/quotes/catalog";
import { computeQuote } from "@/lib/quotes/totals";
import { fmtR } from "@/lib/format";
import type { QuoteApi } from "@/lib/repos/quotes";

const RECENT_LIMIT = 8;

export function QuotesView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const leadId = searchParams.get("leadId");

  const [company, setCompany] = useState("");
  const [contact, setContact] = useState("");
  // Not shown in the form (design has no email field — port 1:1), but the
  // lead-prefill contract still seeds it and it rides along on save.
  const [email, setEmail] = useState<string | null>(null);
  const [users, setUsers] = useState("");
  const [durationMonths, setDurationMonths] = useState(12);
  const [services, setServices] = useState<QuoteServiceDef[]>(QUOTE_SERVICES);
  const [savedQuote, setSavedQuote] = useState<QuoteApi | null>(null);
  const [prefilledLeadId, setPrefilledLeadId] = useState<string | null>(null);
  const [recentQuotes, setRecentQuotes] = useState<QuoteApi[]>([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const nUsers = Math.max(parseInt(users, 10) || 0, 0);

  const totals = useMemo(
    () => computeQuote(services.map((s) => ({ key: s.key, ppu: s.ppu, on: s.on })), nUsers),
    [services, nUsers],
  );

  const refreshRecent = useCallback(async () => {
    setRecentLoading(true);
    try {
      const res = await fetch("/api/quotes");
      if (!res.ok) return;
      const data = (await res.json()) as QuoteApi[];
      setRecentQuotes(data.slice(0, RECENT_LIMIT));
    } catch {
      // The strip is a convenience, not critical path — fail silently.
    } finally {
      setRecentLoading(false);
    }
  }, []);

  useEffect(() => {
    // One-shot fetch-on-mount; see components/leads/use-leads.ts for the
    // accepted pattern this mirrors.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshRecent();
  }, [refreshRecent]);

  useEffect(() => {
    if (!leadId || leadId === prefilledLeadId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/leads/${leadId}`);
        if (!res.ok || cancelled) return;
        const lead = await res.json();
        setCompany(lead.company ?? "");
        setContact(lead.name ?? "");
        setEmail(lead.email ?? null);
        const seededUsers = lead.teamSize ? parseInt(lead.teamSize, 10) : NaN;
        setUsers(Number.isFinite(seededUsers) ? String(seededUsers) : "");
        setPrefilledLeadId(leadId);
      } catch {
        // Prefill is best-effort; leave the form blank if it fails.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [leadId, prefilledLeadId]);

  function toggleService(key: string) {
    setServices((ss) => ss.map((s) => (s.key === key ? { ...s, on: !s.on } : s)));
  }

  function resetForm() {
    setSavedQuote(null);
    setCompany("");
    setContact("");
    setEmail(null);
    setUsers("");
    setDurationMonths(12);
    setServices(QUOTE_SERVICES);
    setConfirmingDelete(false);
  }

  function loadQuote(q: QuoteApi) {
    setSavedQuote(q);
    setCompany(q.company);
    setContact(q.contact);
    setEmail(q.email ?? null);
    setUsers(String(q.users));
    setDurationMonths(q.durationMonths);
    // The persisted services Json always contains the catalog's key union in
    // practice (write path is always QUOTE_SERVICES-shaped); the repo layer
    // widens it to `string` for storage-agnostic typing.
    setServices(q.services.map((s) => ({ ...s })) as QuoteServiceDef[]);
    setConfirmingDelete(false);
  }

  async function handleLoadRecent(id: string) {
    const res = await fetch(`/api/quotes/${id}`);
    if (!res.ok) {
      toast.error("Could not load quote");
      return;
    }
    const q = (await res.json()) as QuoteApi;
    loadQuote(q);
  }

  async function handleSave() {
    if (!company.trim() || !contact.trim()) {
      toast.error("Company and contact are required");
      return;
    }
    setSaving(true);
    try {
      // A quote already loaded (from the recent strip or a prior save)
      // updates in place via PUT; otherwise this is a fresh quote and POST
      // allocates a new Q-####. Fall back to the loaded quote's leadId when
      // the URL has none, so editing a lead-originated quote doesn't sever
      // that link.
      const isUpdate = savedQuote != null;
      const url = isUpdate ? `/api/quotes/${savedQuote.id}` : "/api/quotes";
      const res = await fetch(url, {
        method: isUpdate ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          company,
          contact,
          email,
          users: nUsers,
          durationMonths,
          services,
          leadId: savedQuote?.leadId ?? leadId,
        }),
      });
      if (!res.ok) {
        toast.error(isUpdate ? "Could not update quote" : "Could not save quote");
        return;
      }
      const saved = (await res.json()) as QuoteApi;
      setSavedQuote(saved);
      toast.success(isUpdate ? `${saved.number} updated` : `Saved ${saved.number}`);
      await refreshRecent();
    } catch {
      toast.error("Could not save quote");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteQuote() {
    if (!savedQuote) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/quotes/${savedQuote.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error(res.status === 404 ? "This quote no longer exists" : "Could not delete quote");
        return;
      }
      toast.success("Quote deleted");
      resetForm();
      await refreshRecent();
    } catch {
      toast.error("Could not delete quote");
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  function handleDownload() {
    if (!savedQuote) return;
    window.open(`/api/quotes/${savedQuote.id}/pdf`, "_blank");
  }

  async function handleAccept() {
    if (!savedQuote || savedQuote.status === "accepted") return;
    setAccepting(true);
    try {
      const res = await fetch(`/api/quotes/${savedQuote.id}/accept`, { method: "POST" });
      if (!res.ok) {
        toast.error("Could not accept quote");
        return;
      }
      const { invoiceNumber } = (await res.json()) as { invoiceNumber: string };
      setSavedQuote((q) => (q ? { ...q, status: "accepted" } : q));
      toast.success(`Accepted — invoice ${invoiceNumber} created`, {
        action: { label: "View invoices", onClick: () => router.push("/invoices") },
      });
    } catch {
      toast.error("Could not accept quote");
    } finally {
      setAccepting(false);
    }
  }

  return (
    <div>
      <PageHead
        kicker="Pipeline · proposals"
        title="Quotes"
        actions={
          <>
            <Button variant="outline" onClick={resetForm}>
              <Plus size={15} /> New quote
            </Button>
            <Button variant="outline" disabled={!savedQuote} onClick={handleDownload}>
              <Download size={15} /> Download PDF
            </Button>
            {savedQuote && (
              <Button
                variant="navy"
                disabled={accepting || savedQuote.status === "accepted"}
                onClick={handleAccept}
              >
                <CheckCircle2 size={15} /> {savedQuote.status === "accepted" ? "Accepted" : "Accept & convert"}
              </Button>
            )}
            {savedQuote &&
              (confirmingDelete ? (
                <>
                  <Button
                    variant="outline"
                    className="border-[#c22020] text-[#c22020] hover:bg-[rgba(200,32,32,0.08)]"
                    disabled={deleting}
                    onClick={handleDeleteQuote}
                  >
                    <Trash2 size={15} /> {deleting ? "Deleting…" : "Confirm delete"}
                  </Button>
                  <Button variant="ghost" disabled={deleting} onClick={() => setConfirmingDelete(false)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button variant="outline" onClick={() => setConfirmingDelete(true)}>
                  <Trash2 size={15} /> Delete
                </Button>
              ))}
            <Button variant="accent" disabled={saving} onClick={handleSave}>
              <Save size={15} /> Save quote
            </Button>
          </>
        }
      />

      {recentLoading ? (
        <div className="mb-4 flex items-center gap-2 overflow-x-auto">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[27px] w-[168px] flex-shrink-0 rounded-full" />
          ))}
        </div>
      ) : (
        recentQuotes.length > 0 && (
          <div className="mb-4 flex items-center gap-2 overflow-x-auto">
            {recentQuotes.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => handleLoadRecent(q.id)}
                className="flex-shrink-0 whitespace-nowrap rounded-full border border-border bg-white px-3 py-[6px] font-mono text-[11px] text-[#3a3a3f] transition-colors hover:bg-[#f8f8fa]"
              >
                {q.number} · {q.company} · {fmtR(q.total)}
              </button>
            ))}
          </div>
        )
      )}

      <div className="flex flex-col gap-4 md:grid md:grid-cols-[380px_1fr] md:items-stretch md:h-[calc(100vh_-_210px)] md:min-h-[480px]">
        <QuoteFormPanel
          company={company}
          contact={contact}
          users={users}
          durationMonths={durationMonths}
          services={services}
          onCompanyChange={setCompany}
          onContactChange={setContact}
          onUsersChange={setUsers}
          onDurationChange={setDurationMonths}
          onToggleService={toggleService}
        />
        <QuotePreview
          number={savedQuote?.number ?? "Draft"}
          company={company}
          contact={contact}
          users={nUsers}
          durationMonths={durationMonths}
          services={services}
          subtotal={totals.subtotal}
          vat={totals.vat}
          total={totals.total}
          date={savedQuote?.createdAt ?? new Date()}
        />
      </div>
    </div>
  );
}
