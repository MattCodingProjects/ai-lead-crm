"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Bot, Gauge, Hourglass, Timer } from "lucide-react";
import { PageHead } from "@/components/ui/page-head";
import { StatCard } from "@/components/ui/stat-card";
import { MonoLabel } from "@/components/ui/mono-label";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { QueueItem } from "@/components/agent/queue-item";
import { ThresholdCard } from "@/components/agent/threshold-card";
import { ChannelToggles, type ChannelKey } from "@/components/agent/channel-toggles";
import { useAgentQueue } from "@/components/agent/use-agent-queue";

export type AgentQueueItemApi = {
  id: string;
  leadId: string;
  leadName: string;
  company: string | null;
  // Transmission channel (email/whatsapp) — governs the approve flow (e.g.
  // the whatsapp copy-modal), not the row's visible badge, which is driven
  // by `source` instead (the lead's origin: meta/website/whatsapp/referral).
  channel: string;
  source: string;
  draftText: string;
  confidence: number;
  state: string;
  createdAt: string;
};

export type AgentQueueStats = {
  handledWeek: number;
  avgConfidence: number;
  awaiting: number;
  medianResponseMin: number;
};

export type AgentSettingsApi = {
  id: string;
  thresholdPct: number;
  channelWhatsapp: boolean;
  channelMeta: boolean;
  channelWebsite: boolean;
  channelEmail: boolean;
  channelGoogle: boolean;
  updatedAt: string;
};

export type ApproveReplyResponse = { manualSend: boolean; text: string } | null;

const CHANNEL_KEYS: ChannelKey[] = ["channelWhatsapp", "channelMeta", "channelGoogle", "channelWebsite", "channelEmail"];

export function AgentView() {
  const [settings, setSettings] = useState<AgentSettingsApi | null>(null);
  const { stats, items, loading: queueLoading, refresh: refreshQueue } = useAgentQueue();
  const [threshold, setThreshold] = useState(85);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/agent/settings");
      if (!res.ok) {
        toast.error("Could not load agent settings");
        return;
      }
      const data = (await res.json()) as AgentSettingsApi;
      setSettings(data);
      setThreshold(data.thresholdPct);
    } catch {
      toast.error("Could not load agent settings");
    }
  }, []);

  useEffect(() => {
    // One-shot fetch-on-mount; setState below happens after the awaited
    // fetch, not synchronously during the effect. (Queue fetch is handled by
    // useAgentQueue; only settings — which needs optimistic local mutation
    // on top, not a fit for the shared useFetch hook — is loaded here.)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSettings();
  }, [loadSettings]);

  async function commitThreshold() {
    if (!settings || threshold === settings.thresholdPct) return;
    const previous = settings.thresholdPct;
    try {
      const res = await fetch("/api/agent/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ thresholdPct: threshold }),
      });
      if (!res.ok) throw new Error("failed");
      const updated = (await res.json()) as AgentSettingsApi;
      setSettings(updated);
    } catch {
      toast.error("Could not save the threshold");
      setThreshold(previous);
    }
  }

  async function handleToggle(key: ChannelKey, value: boolean) {
    if (!settings) return;
    const previous = settings[key];
    setSettings({ ...settings, [key]: value });
    try {
      const res = await fetch("/api/agent/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      if (!res.ok) throw new Error("failed");
      const updated = (await res.json()) as AgentSettingsApi;
      setSettings(updated);
    } catch {
      toast.error("Could not update the channel");
      setSettings((s) => (s ? { ...s, [key]: previous } : s));
    }
  }

  async function handleApprove(replyId: string, text?: string): Promise<ApproveReplyResponse> {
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
      await refreshQueue();
      return null;
    }
    const data = (await res.json()) as { manualSend: boolean; text: string };
    toast.success(data.manualSend ? "Reply approved — copy it across to WhatsApp" : "Reply sent");
    await refreshQueue();
    return data;
  }

  async function handleMarkSentExternally(replyId: string) {
    const res = await fetch(`/api/replies/${replyId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "mark_sent_externally" }),
    });
    if (!res.ok) {
      toast.error(res.status === 409 ? "This reply was already handled" : "Could not mark the reply");
      await refreshQueue();
      return false;
    }
    toast.success("Marked as replied outside the CRM");
    await refreshQueue();
    return true;
  }

  const channelValues = settings
    ? {
        channelWhatsapp: settings.channelWhatsapp,
        channelMeta: settings.channelMeta,
        channelGoogle: settings.channelGoogle,
        channelWebsite: settings.channelWebsite,
        channelEmail: settings.channelEmail,
      }
    : Object.fromEntries(CHANNEL_KEYS.map((k) => [k, true])) as Record<ChannelKey, boolean>;

  return (
    <div>
      <PageHead
        kicker="Automation · responses"
        title="AI Agent"
        actions={
          <span className="inline-flex items-center gap-[7px] font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#1b7a35]">
            <span
              className="inline-block h-[7px] w-[7px] rounded-full bg-good"
              style={{ boxShadow: "0 0 8px rgba(40,167,69,0.6)" }}
            />
            Active
          </span>
        }
      />

      <div className="grid grid-cols-4 gap-[14px]">
        <StatCard label="Handled this week" figure={stats?.handledWeek ?? "—"} sub="sent or approved, last 7 days" icon={<Bot size={16} />} />
        <StatCard
          label="Avg confidence"
          figure={stats ? `${stats.avgConfidence}%` : "—"}
          sub="across drafted replies, last 14 days"
          accent="var(--blue-600)"
          icon={<Gauge size={16} />}
        />
        <StatCard label="Awaiting approval" figure={stats?.awaiting ?? "—"} sub="need an operator decision" icon={<Hourglass size={16} />} />
        <StatCard
          label="Median response time"
          figure={stats ? `${stats.medianResponseMin} min` : "—"}
          sub="time to send, sent replies"
          accent="var(--good)"
          icon={<Timer size={16} />}
        />
      </div>

      <div className="mt-[14px] grid items-start gap-[14px]" style={{ gridTemplateColumns: "1fr 320px" }}>
        <div className="overflow-hidden rounded-xl border border-border bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between border-b border-border px-[18px] py-3">
            <MonoLabel>Response queue</MonoLabel>
            <span className="font-mono text-[10.5px] text-[#a8a8ae]">{items.length} drafted</span>
          </div>
          {queueLoading ? (
            <SkeletonRows count={4} height={78} />
          ) : items.length === 0 ? (
            <EmptyState kicker="All clear" title="Nothing waiting" description="Drafts appear here for review." />
          ) : (
            items.map((item, i) => (
              <QueueItem key={item.id} item={item} threshold={threshold} last={i === items.length - 1} onApprove={handleApprove} onMarkSentExternally={handleMarkSentExternally} />
            ))
          )}
        </div>

        <div className="flex flex-col gap-[14px]">
          <ThresholdCard value={threshold} onChange={setThreshold} onCommit={commitThreshold} items={items} />
          <ChannelToggles values={channelValues} onChange={handleToggle} />
          <div className="px-[2px] text-[11.5px] leading-[1.6] text-[#7a7a80]">
            The agent never invents pricing — quotes are always drafted from the Quotes tool and approved by a human.
          </div>
        </div>
      </div>
    </div>
  );
}
