import { Globe, Megaphone, MessageCircle, Search, Users } from "lucide-react";

export type LeadSource = "Meta Ads" | "Website" | "WhatsApp" | "Referral" | "Google Ads";

const SOURCE_MAP: Record<
  LeadSource,
  { bg: string; fg: string; Icon: typeof Globe }
> = {
  "Meta Ads": { bg: "rgba(8,102,255,0.09)", fg: "#0866ff", Icon: Megaphone },
  Website: { bg: "var(--bar-050)", fg: "var(--navy-600)", Icon: Globe },
  WhatsApp: { bg: "rgba(29,168,81,0.10)", fg: "var(--wa)", Icon: MessageCircle },
  Referral: { bg: "#f4f4f6", fg: "#4a4a4f", Icon: Users },
  "Google Ads": { bg: "rgba(66,133,244,0.09)", fg: "#4285F4", Icon: Search },
};

export function SourceChip({ source }: { source: LeadSource }) {
  const m = SOURCE_MAP[source] ?? SOURCE_MAP.Website;
  const { Icon } = m;
  return (
    <span
      className="inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-[9px] py-[3px] font-mono text-[10.5px] tracking-[0.04em]"
      style={{ background: m.bg, color: m.fg }}
    >
      <Icon size={11} strokeWidth={2.2} /> {source}
    </span>
  );
}
