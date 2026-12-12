import type { LeadSource, LeadStatus } from "@prisma/client";
import type { LeadSource as SourceChipSource } from "@/components/ui/source-chip";
import type { LeadStatusValue } from "@/components/ui/status-pill";

// The DB stores lowercase enum values; the design's SourceChip/StatusPill
// primitives are typed against the display strings from the prototype.
const SOURCE_LABELS: Record<LeadSource, SourceChipSource> = {
  meta: "Meta Ads",
  website: "Website",
  whatsapp: "WhatsApp",
  referral: "Referral",
  google: "Google Ads",
};

const STATUS_LABELS: Record<LeadStatus, LeadStatusValue> = {
  new: "New",
  reviewing: "Reviewing",
  ai_replied: "AI replied",
  qualified: "Qualified",
  quoted: "Quoted",
  disqualified: "Disqualified",
};

export function sourceLabel(source: LeadSource): SourceChipSource {
  return SOURCE_LABELS[source] ?? "Website";
}

export function statusLabel(status: LeadStatus): LeadStatusValue {
  return STATUS_LABELS[status] ?? "New";
}

export type SourceFilterKey = "all" | "meta" | "google" | "website" | "whatsapp";

export const SOURCE_FILTERS: { key: SourceFilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "meta", label: "Meta Ads" },
  { key: "google", label: "Google" },
  { key: "website", label: "Website" },
  { key: "whatsapp", label: "WhatsApp" },
];
