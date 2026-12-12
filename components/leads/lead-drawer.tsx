"use client";

import { useEffect, useState } from "react";
import { Bot, Pencil, Send, Trash2, UserCheck, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfBar } from "@/components/ui/conf-bar";
import { MonoLabel } from "@/components/ui/mono-label";
import { SourceChip } from "@/components/ui/source-chip";
import { StatusPill } from "@/components/ui/status-pill";
import { relTime } from "@/lib/format";
import { sourceLabel, statusLabel } from "@/components/leads/lead-labels";
import type { LeadApi } from "@/lib/repos/leads";

type ApproveReplyResponse = { manualSend: boolean; text: string } | null;

export function LeadDrawer({
  lead,
  onClose,
  onDisqualify,
  onDelete,
  onQualify,
  onApproveReply,
  onRejectReply,
  onMarkSentExternally,
}: {
  lead: LeadApi | null;
  onClose: () => void;
  onDisqualify: (lead: LeadApi) => void;
  onDelete?: (lead: LeadApi) => void | Promise<void>;
  onQualify?: (lead: LeadApi) => void;
  onApproveReply?: (replyId: string, text?: string) => Promise<ApproveReplyResponse>;
  onRejectReply?: (replyId: string) => Promise<boolean>;
  onMarkSentExternally?: (replyId: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState("");
  const [busy, setBusy] = useState<"approve" | "edit" | "reject" | "mark" | "delete" | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [manualSend, setManualSend] = useState<{ text: string } | null>(null);

  useEffect(() => {
    if (!lead) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Dismiss the manual-send modal first if it's open; otherwise close the drawer.
      if (manualSend) setManualSend(null);
      else onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lead, manualSend, onClose]);

  if (!lead) return null;

  const reply = lead.latestReply;
  const actionable = reply?.state === "awaiting_approval";

  async function handleApprove() {
    if (!reply || !onApproveReply) return;
    setBusy("approve");
    try {
      const result = await onApproveReply(reply.id);
      if (result?.manualSend) setManualSend({ text: result.text });
    } finally {
      setBusy(null);
    }
  }

  function startEdit() {
    if (!reply) return;
    setEditText(reply.finalText ?? reply.draftText);
    setEditing(true);
  }

  async function handleSaveEdit() {
    if (!reply || !onApproveReply || editText.trim().length === 0) return;
    setBusy("edit");
    try {
      const result = await onApproveReply(reply.id, editText);
      if (result?.manualSend) setManualSend({ text: result.text });
      setEditing(false);
    } finally {
      setBusy(null);
    }
  }

  async function handleReject() {
    if (!reply || !onRejectReply) return;
    setBusy("reject");
    try {
      await onRejectReply(reply.id);
    } finally {
      setBusy(null);
    }
  }

  async function handleMarkSentExternally() {
    if (!reply || !onMarkSentExternally) return;
    setBusy("mark");
    try {
      await onMarkSentExternally(reply.id);
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete() {
    if (!lead || !onDelete) return;
    setBusy("delete");
    try {
      await onDelete(lead);
    } finally {
      setBusy(null);
      setConfirmingDelete(false);
    }
  }

  return (
    <div
      role="complementary"
      aria-label="Lead detail"
      className="fixed inset-0 z-40 flex w-full flex-col overflow-hidden bg-white md:static md:inset-auto md:z-auto md:w-[380px] md:flex-shrink-0 md:rounded-xl md:border md:border-border md:shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
      style={{ maxHeight: "100%" }}
    >
      <div className="flex items-center gap-3 border-b border-border px-5 py-4">
        <Avatar name={lead.name} />
        <div className="min-w-0 flex-1">
          <div className="font-serif text-[19px] tracking-[-0.01em] text-[#1d1d1f]">{lead.name}</div>
          <div className="text-xs text-[#7a7a80]">
            {lead.company}
            {lead.teamSize ? ` · ${lead.teamSize}` : ""}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded p-1 text-[#7a7a80] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        >
          <X size={17} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <SourceChip source={sourceLabel(lead.source)} />
          <StatusPill status={statusLabel(lead.status)} />
          {lead.campaign && (
            <span className="font-mono text-[10px] tracking-[0.04em] text-[#c8c8ce]">{lead.campaign}</span>
          )}
        </div>

        <div className="mt-4">
          <MonoLabel className="mb-[7px]">Enquiry</MonoLabel>
          <div className="rounded-[9px] border border-border bg-[#f8f8fa] px-[14px] py-3 text-[13.5px] leading-[1.65] text-[#3a3a3f]">
            {lead.message}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <MonoLabel className="mb-1">Email</MonoLabel>
            <div className="break-all text-[12.5px] text-[#1d1d1f]">{lead.email ?? "—"}</div>
          </div>
          <div>
            <MonoLabel className="mb-1">Phone</MonoLabel>
            <div className="text-[12.5px] text-[#1d1d1f]">{lead.phone ?? "—"}</div>
          </div>
          <div>
            <MonoLabel className="mb-1">Qualification score</MonoLabel>
            {lead.score == null ? (
              <span className="font-mono text-[11.5px] text-[#c8c8ce]">—</span>
            ) : (
              <ConfBar value={lead.score} width={70} />
            )}
          </div>
          <div>
            <MonoLabel className="mb-1">Received</MonoLabel>
            <div className="text-[12.5px] text-[#1d1d1f]">{relTime(lead.createdAt)}</div>
          </div>
        </div>

        {reply && (
          <div className="mt-[18px] overflow-hidden rounded-[10px] border border-[#abcbe9]">
            <div className="flex items-center justify-between border-b border-[#abcbe9] bg-bar-050 px-[14px] py-[9px]">
              <span className="inline-flex items-center gap-[7px] font-mono text-[10px] uppercase tracking-[0.12em] text-navy-600">
                <Bot size={13} strokeWidth={2} /> AI drafted reply
              </span>
              <div className="flex items-center gap-2">
                {reply.state === "sent_externally" && (
                  <span className="rounded-full bg-[#f4f4f6] px-[8px] py-[2px] font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#7a7a80]">
                    Sent externally
                  </span>
                )}
                <ConfBar value={reply.confidence} width={54} />
              </div>
            </div>
            {editing ? (
              <div className="px-[14px] py-3">
                <textarea
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  rows={5}
                  className="w-full resize-none rounded-[7px] border border-border px-3 py-2 text-[13px] leading-[1.65] text-[#3a3a3f] focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
            ) : (
              <div className="px-[14px] py-3 text-[13px] leading-[1.65] text-[#3a3a3f]">
                {reply.finalText ?? reply.draftText}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-border bg-[#f8f8fa] px-5 py-[14px]">
        {actionable && !editing && (
          <div className="flex gap-2">
            <Button variant="accent" className="flex-1" disabled={busy !== null} onClick={handleApprove}>
              <Send size={14} /> {busy === "approve" ? "Sending…" : "Approve & send"}
            </Button>
            <Button variant="outline" disabled={busy !== null} onClick={startEdit}>
              <Pencil size={14} /> Edit
            </Button>
          </div>
        )}

        {actionable && editing && (
          <div className="flex gap-2">
            <Button
              variant="accent"
              className="flex-1"
              disabled={busy !== null || editText.trim().length === 0}
              onClick={handleSaveEdit}
            >
              <Send size={14} /> {busy === "edit" ? "Sending…" : "Save & send"}
            </Button>
            <Button variant="outline" disabled={busy !== null} onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        )}

        {actionable && (
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleMarkSentExternally}
              disabled={busy !== null}
              className="rounded text-[12px] text-[#7a7a80] underline decoration-dotted underline-offset-2 hover:text-[#3a3a3f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-50"
            >
              {busy === "mark" ? "Marking…" : "Replied outside CRM"}
            </button>
            <button
              type="button"
              onClick={handleReject}
              disabled={busy !== null}
              className="rounded text-[12px] text-[#7a7a80] underline decoration-dotted underline-offset-2 hover:text-[#3a3a3f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-50"
            >
              Reject reply
            </button>
          </div>
        )}

        <div className="flex gap-2">
          <Button variant="navy" className="flex-1" onClick={() => onQualify?.(lead)}>
            <UserCheck size={14} /> Qualify → client
          </Button>
          <Button variant="ghost" onClick={() => onDisqualify(lead)}>
            Disqualify
          </Button>
        </div>

        {onDelete &&
          (confirmingDelete ? (
            <div className="flex items-center justify-between gap-2 rounded-[7px] border border-[rgba(200,32,32,0.25)] bg-[rgba(200,32,32,0.05)] px-3 py-2">
              <span className="text-[12px] text-[#8a2020]">Delete this lead permanently?</span>
              <div className="flex flex-shrink-0 gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={busy !== null}
                  className="rounded-[6px] bg-[#c22020] px-[10px] py-[5px] text-[11.5px] font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c22020] disabled:opacity-50"
                >
                  {busy === "delete" ? "Deleting…" : "Delete"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={busy !== null}
                  className="rounded-[6px] border border-border px-[10px] py-[5px] text-[11.5px] text-[#3a3a3f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="inline-flex items-center gap-[6px] self-start rounded text-[12px] text-[#a04040] hover:text-[#c22020] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            >
              <Trash2 size={13} strokeWidth={1.9} /> Delete lead
            </button>
          ))}
      </div>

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
