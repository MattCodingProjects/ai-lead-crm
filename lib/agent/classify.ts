export type LeadSourceLike = "meta" | "website" | "whatsapp" | "referral" | "google";

export type ClassifyLeadInput = {
  source: LeadSourceLike;
  email?: string | null;
};

export type AgentSettingsLike = {
  thresholdPct: number;
  channelMeta: boolean;
  channelWebsite: boolean;
  channelWhatsapp: boolean;
  channelEmail: boolean;
  channelGoogle: boolean;
};

export type ClassifyResult = {
  channel: "email" | "whatsapp";
  autoSend: boolean;
};

// Pure, no IO. THE rule: a whatsapp-source lead is always whatsapp channel and
// never auto-sends — the sales WhatsApp number is human-operated.
export function classify(lead: ClassifyLeadInput, confidence: number, s: AgentSettingsLike): ClassifyResult {
  const channel: "email" | "whatsapp" = lead.source === "whatsapp" || !lead.email ? "whatsapp" : "email";

  const sourceToggle: Record<LeadSourceLike, boolean> = {
    meta: s.channelMeta,
    website: s.channelWebsite,
    whatsapp: s.channelWhatsapp,
    referral: s.channelEmail,
    google: s.channelGoogle,
  };

  const autoSend = channel === "email" && sourceToggle[lead.source] && confidence >= s.thresholdPct;

  return { channel, autoSend };
}
