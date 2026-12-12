"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/ui/page-head";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { QUOTE_SERVICES } from "@/lib/quotes/catalog";
import { useReplySettings, type ReplySettingsApi } from "@/components/settings/use-reply-settings";

// Same navy-card / form-field system as components/quotes/quote-form-panel.tsx
// (this screen has no design reference — built app-consistent from those
// tokens and primitives rather than a new visual language).
const FIELD_CLASSES =
  "box-border w-full rounded-[6px] border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.07)] px-3 py-2 font-sans text-[13px] text-white outline-none focus:border-[rgba(255,255,255,0.28)]";
const TEXTAREA_CLASSES = `${FIELD_CLASSES} resize-none leading-[1.6]`;

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="mb-3 font-sans text-[10px] font-bold uppercase tracking-[0.1em] text-blue-500">{children}</div>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <span className="mb-[5px] block font-sans text-[11.5px] font-medium text-[rgba(255,255,255,0.65)]">
      {children}
    </span>
  );
}

// The API requires a non-empty subject (lib/validation.ts: min(1)) — surface
// that as a disabled Save rather than letting the PUT 400 and silently drop
// every other edit in the same full-payload save.
async function describeSaveError(res: Response): Promise<string> {
  try {
    const body = await res.json();
    const issue = Array.isArray(body?.issues) ? body.issues[0] : undefined;
    if (issue?.message) {
      const field = Array.isArray(issue.path) && issue.path.length > 0 ? String(issue.path[0]) : null;
      return field ? `Could not save settings — ${field}: ${issue.message}` : `Could not save settings — ${issue.message}`;
    }
  } catch {
    // Response wasn't JSON, or didn't match the validation-error shape —
    // fall through to the generic message.
  }
  return "Could not save settings";
}

function ReplyForm({ settings, onSaved }: { settings: ReplySettingsApi; onSaved: () => void }) {
  const [signature, setSignature] = useState(settings.signature);
  const [subject, setSubject] = useState(settings.subject);
  const [agentGuidance, setAgentGuidance] = useState(settings.agentGuidance);
  const [serviceIntros, setServiceIntros] = useState<Record<string, string>>(settings.serviceIntros ?? {});
  const [saving, setSaving] = useState(false);
  const subjectEmpty = subject.trim().length === 0;

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/reply", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ signature, subject, agentGuidance, serviceIntros }),
      });
      if (!res.ok) {
        toast.error(await describeSaveError(res));
        return;
      }
      toast.success("Settings saved");
      onSaved();
    } catch {
      toast.error("Could not save settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-xl bg-navy-900 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="border-b border-[rgba(255,255,255,0.08)] px-[22px] pb-[14px] pt-[18px]">
        <div className="font-sans text-[14.5px] font-semibold text-white">Reply & email</div>
        <div className="mt-[3px] text-[11.5px] text-[rgba(255,255,255,0.45)]">
          Templates the AI agent and outbound emails draw from
        </div>
      </div>

      <div className="flex flex-col gap-[26px] px-[22px] py-[20px]">
        <div>
          <SectionLabel>Signature &amp; subject</SectionLabel>
          <label className="mb-[14px] block">
            <FieldLabel>Signature</FieldLabel>
            <textarea
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              rows={3}
              className={TEXTAREA_CLASSES}
            />
          </label>
          <label className="block">
            <FieldLabel>Email subject</FieldLabel>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              aria-invalid={subjectEmpty}
              className={FIELD_CLASSES}
            />
            {subjectEmpty && (
              <p className="mt-[6px] text-[11.5px] leading-[1.5] text-[#f87171]">Subject can&apos;t be empty.</p>
            )}
          </label>
        </div>

        <div>
          <SectionLabel>House voice</SectionLabel>
          <label className="block">
            <FieldLabel>Guidance for the AI</FieldLabel>
            <textarea
              value={agentGuidance}
              onChange={(e) => setAgentGuidance(e.target.value)}
              rows={4}
              className={TEXTAREA_CLASSES}
            />
          </label>
          <p className="mt-[6px] text-[11.5px] leading-[1.5] text-[rgba(255,255,255,0.4)]">
            Extra instructions for the AI when drafting replies. Pricing rules always take precedence.
          </p>
        </div>

        <div>
          <SectionLabel>Per-service intros</SectionLabel>
          <div className="flex flex-col gap-[14px]">
            {QUOTE_SERVICES.map((service) => (
              <label key={service.key} className="block">
                <FieldLabel>{service.name}</FieldLabel>
                <textarea
                  value={serviceIntros[service.key] ?? ""}
                  onChange={(e) => setServiceIntros((prev) => ({ ...prev, [service.key]: e.target.value }))}
                  rows={2}
                  className={TEXTAREA_CLASSES}
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="flex justify-end border-t border-[rgba(255,255,255,0.08)] px-[22px] py-[14px]">
        <Button variant="accent" disabled={saving || subjectEmpty} onClick={handleSave}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}

export function ReplySettingsView() {
  const { settings, loading, refresh } = useReplySettings();

  return (
    <div>
      <PageHead kicker="Configuration" title="Settings" />
      {settings ? (
        // Keyed by updatedAt so a successful save (which refetches) remounts
        // the form with the server-confirmed values instead of an effect
        // re-syncing local state mid-edit.
        <ReplyForm key={settings.updatedAt} settings={settings} onSaved={refresh} />
      ) : loading ? (
        <div className="rounded-xl bg-navy-900 px-[22px] py-[18px]">
          <Skeleton className="mb-3 h-3 w-32 bg-[rgba(255,255,255,0.08)]" />
          <Skeleton className="h-[76px] w-full bg-[rgba(255,255,255,0.08)]" />
        </div>
      ) : (
        <div className="rounded-xl bg-navy-900 px-[22px] py-[18px] text-[13px] text-[rgba(255,255,255,0.5)]">
          Could not load settings.
        </div>
      )}
    </div>
  );
}
