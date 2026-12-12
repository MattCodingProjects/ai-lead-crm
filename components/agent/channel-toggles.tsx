"use client";

import { Globe, Mail, Megaphone, MessageCircle, Search } from "lucide-react";
import { MonoLabel } from "@/components/ui/mono-label";

export type ChannelKey = "channelWhatsapp" | "channelMeta" | "channelWebsite" | "channelEmail" | "channelGoogle";

const CHANNELS: { key: ChannelKey; label: string; icon: typeof Globe }[] = [
  { key: "channelWhatsapp", label: "WhatsApp", icon: MessageCircle },
  { key: "channelMeta", label: "Meta lead ads", icon: Megaphone },
  { key: "channelGoogle", label: "Google Ads", icon: Search },
  { key: "channelWebsite", label: "Website", icon: Globe },
  { key: "channelEmail", label: "Email", icon: Mail },
];

function Toggle({
  on,
  onChange,
  label,
  icon: Icon,
}: {
  on: boolean;
  onChange: (value: boolean) => void;
  label: string;
  icon: typeof Globe;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className="flex w-full items-center gap-[10px] rounded-[9px] border border-border bg-white px-[13px] py-[10px] text-left"
    >
      <span className="inline-flex" style={{ color: on ? "var(--navy-600)" : "#c8c8ce" }}>
        <Icon size={16} strokeWidth={1.9} />
      </span>
      <span className="flex-1 text-[13px] font-medium" style={{ color: on ? "#1d1d1f" : "#7a7a80" }}>
        {label}
      </span>
      <span
        role="switch"
        aria-checked={on}
        aria-label={label}
        className="relative flex-shrink-0 rounded-[20px] transition-colors"
        style={{ width: 34, height: 20, background: on ? "var(--good)" : "#d4d4d8" }}
      >
        <span
          className="absolute top-[2px] h-4 w-4 rounded-full bg-white shadow-sm transition-[left]"
          style={{ left: on ? 16 : 2 }}
        />
      </span>
    </button>
  );
}

export function ChannelToggles({
  values,
  onChange,
}: {
  values: Record<ChannelKey, boolean>;
  onChange: (key: ChannelKey, value: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <MonoLabel className="px-[2px]">Channels</MonoLabel>
      {CHANNELS.map((c) => (
        <Toggle key={c.key} on={values[c.key]} onChange={(v) => onChange(c.key, v)} label={c.label} icon={c.icon} />
      ))}
    </div>
  );
}
