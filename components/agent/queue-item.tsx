"use client";

import { useState } from "react";
import { Check, Globe, Hourglass, Megaphone, MessageCircle, Search, Send, Users, X as XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfBar } from "@/components/ui/conf-bar";
import { relTime } from "@/lib/format";
import type { AgentQueueItemApi, ApproveReplyResponse } from "@/components/agent/agent-view";

const SENT_STATES = new Set(["auto_sent", "approved", "edited"]);

const SENT_LABEL: Record<string, string> = {
  auto_sent: "Auto-sent",
  approved: "Approved",
  edited: "Edited",
};

const SOURCE_LABEL: Record<string, string> = {
  meta: "Meta Ads",
  website: "Website",
  whatsapp: "WhatsApp",
  referral: "Referral",
  google: "Google Ads",
};

const SOURCE_ICON: Record<string, typeof Globe> = {
  meta: Megaphone,
  website: Globe,
  whatsapp: MessageCircle,
  referral: Users,
  google: Search,
};

export function QueueItem({
  item,
  threshold,
  last,
  onApprove,
  onMarkSentExternally,
}: {
  item: AgentQueueItemApi;
  threshold: number;
  last: boolean;
  onApprove: (replyId: string, text?: string) => Promise<ApproveReplyResponse>;
  onMarkSentExternally: (replyId: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState("");
  const [busy, setBusy] = useState<"approve" | "edit" | "mark" | null>(null);
  const [manualSend, setManualSend] = useState<{ text: string } | null>(null);

  const isSent = SENT_STATES.has(item.state);
  const isAwaiting = item.state === "awaiting_approval";
  const isExternal = item.state === "sent_externally";
  const wouldAutoSend = item.confidence >= threshold;
  // Sent items keep the outcome they actually had. Awaiting items preview
  // where the current (possibly unsaved) threshold would put them — moving
  // the slider re-classes these instantly without touching persisted state.
  const auto = isSent || (isAwaiting && wouldAutoSend);
  const pillLabel = isSent
    ? (SENT_LABEL[item.state] ?? item.state)
    : isAwaiting
      ? (wouldAutoSend ? "Auto-send" : "Needs approval")
      : isExternal
        ? "Sent externally"
        : "Rejected";

  const SourceIcon = SOURCE_ICON[item.source] ?? Globe;
  const sourceLabel = SOURCE_LABEL[item.source] ?? item.source;

  function startEdit() {
    setEditText(item.draftText);
    setEditing(true);
  }

  async function handleApprove() {
    setBusy("approve");
    try {
      const result = await onApprove(item.id);
      if (result?.manualSend) setManualSend({ text: result.text });
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveEdit() {
    if (editText.trim().length === 0) return;
    setBusy("edit");
    try {
      const result = await onApprove(item.id, editText);
      if (result?.manualSend) setManualSend({ text: result.text });
      setEditing(false);
    } finally {
      setBusy(null);
    }
  }

  async function handleMarkSentExternally() {
    setBusy("mark");
    try {
      await onMarkSentExternally(item.id);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      className="flex items-start gap-[14px] px-[18px] py-[14px]"
      style={{ borderBottom: last ? "none" : "1px solid var(--border-subtle, rgba(0,0,0,0.09))" }}
    >
      <span
        className="mt-[2px] inline-flex h-[30px] w-[30px] flex-shrink-0 items-center justify-center rounded-full"
        style={{
          background: auto ? "rgba(40,167,69,0.10)" : isAwaiting ? "#fef3c7" : "#f4f4f6",
          color: auto ? "#1b7a35" : isAwaiting ? "#b45309" : "#7a7a80",
        }}
      >
        {auto ? <Check size={14} strokeWidth={2.2} /> : isAwaiting ? <Hourglass size={14} strokeWidth={2.2} /> : isExternal ? <Check size={14} strokeWidth={2.2} /> : <XIcon size={14} strokeWidth={2.2} />}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13.5px] font-semibold text-[#1d1d1f]">{item.leadName}</span>
          <span className="text-xs text-[#7a7a80]">{item.company ?? "—"}</span>
          <span className="inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#a8a8ae]">
            <SourceIcon size={11} strokeWidth={2} /> {sourceLabel}
          </span>
        </div>

        {editing ? (
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            rows={4}
            className="mt-2 w-full resize-none rounded-[7px] border border-border px-3 py-2 text-[13px] leading-[1.6] text-[#3a3a3f] focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        ) : (
          <div className="mt-1 overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px] text-[#3a3a3f]">
            {item.draftText}
          </div>
        )}

        <div className="mt-2 flex items-center gap-3">
          <ConfBar value={item.confidence} width={80} />
          <span
            className="rounded-full px-[8px] py-[2px] font-mono text-[9.5px] uppercase tracking-[0.08em]"
            style={{ background: auto ? "rgba(40,167,69,0.10)" : isAwaiting ? "#fef3c7" : "#f4f4f6", color: auto ? "#1b7a35" : isAwaiting ? "#b45309" : "#7a7a80" }}
          >
            {pillLabel}
          </span>
          <span className="font-mono text-[10px] text-[#a8a8ae]">{relTime(item.createdAt)}</span>
        </div>
      </div>

      {isAwaiting && !editing && (
        <div className="flex flex-shrink-0 gap-[6px]">
          <Button variant="accent" className="h-8 px-[10px] text-xs" disabled={busy !== null} onClick={handleApprove}>
            <Send size={13} /> {busy === "approve" ? "Sending…" : "Approve"}
          </Button>
          <Button variant="ghost" className="h-8 px-[10px] text-xs" disabled={busy !== null} onClick={startEdit}>
            Edit
          </Button>
          <Button variant="ghost" className="h-8 px-[10px] text-xs" disabled={busy !== null} onClick={handleMarkSentExternally}>
            {busy === "mark" ? "Marking…" : "Replied outside CRM"}
          </Button>
        </div>
      )}

      {isAwaiting && editing && (
        <div className="flex flex-shrink-0 gap-[6px]">
          <Button
            variant="accent"
            className="h-8 px-[10px] text-xs"
            disabled={busy !== null || editText.trim().length === 0}
            onClick={handleSaveEdit}
          >
            <Send size={13} /> {busy === "edit" ? "Sending…" : "Save"}
          </Button>
          <Button variant="ghost" className="h-8 px-[10px] text-xs" disabled={busy !== null} onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      )}

      {manualSend && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(13,27,42,0.45)] p-6"
          onClick={() => setManualSend(null)}
        >
          <div
            className="w-[420px] max-w-full overflow-hidden rounded-xl border border-border bg-white shadow-[0_20px_60px_rgba(0,0,0,0.25)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 pb-2 pt-6">
              <h3 className="font-serif text-[17px] text-[#1d1d1f]">Send this reply manually</h3>
              <p className="mt-2 text-[13px] leading-[1.55] text-[#7a7a80]">
                This lead replies over WhatsApp — the CRM can&apos;t send it for you. Copy the text below and send it
                from WhatsApp yourself.
              </p>
              <textarea
                readOnly
                value={manualSend.text}
                rows={6}
                className="mt-4 w-full resize-none rounded-[7px] border border-border bg-[#f8f8fa] px-3 py-2 text-[13px] leading-[1.65] text-[#3a3a3f] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-border bg-[#f8f8fa] px-6 py-[14px]">
              <Button variant="outline" onClick={() => navigator.clipboard.writeText(manualSend.text)}>
                Copy text
              </Button>
              <Button variant="navy" onClick={() => setManualSend(null)}>
                Mark as sent by operator
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
