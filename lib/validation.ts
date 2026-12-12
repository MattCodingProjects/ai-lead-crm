import { z } from "zod";
import { QUOTE_SERVICES } from "@/lib/quotes/catalog";

const leadSource = z.enum(["meta", "website", "whatsapp", "referral", "google"]);
const clientTier = z.enum(["core", "secure"]);
const clientStage = z.enum(["current", "future", "potential"]);

// Edge validation for caller-facing writes only (enquiries + session lead/
// client routes). Deliberately NOT applied to the Meta ingest path — that
// mapper builds a LeadCreateData object and calls createLead directly,
// bypassing these Zod schemas entirely, so a malformed/missing email or
// phone from a Meta instant form can never cause a lead to be dropped.
const email = z.string().email();
const phone = z.string().min(6).max(32).regex(/^[+0-9()\-\s]+$/);

// score/status/metaLeadgenId are server-owned: deliberately absent from both
// schemas so Zod strips them from any client-supplied body. Status changes
// happen only via action endpoints and direct repo calls.
export const leadCreate = z.object({
  name: z.string().min(1),
  message: z.string().min(1),
  source: leadSource,
  company: z.string().optional(),
  email: email.optional(),
  phone: phone.optional(),
  teamSize: z.string().optional(),
  campaign: z.string().optional(),
});

// Narrower than leadCreate: the public /api/enquiries endpoint only ever
// receives leads from the caller-facing channels (website form, WhatsApp helpdesk,
// and Google-Ads-tagged website visits). "meta" arrives via the Meta webhook/poller
// (Task 14) and "referral" is entered by staff — neither is a valid source for a
// third-party bearer-token caller.
export const enquiryCreate = z.object({
  name: z.string().min(1),
  message: z.string().min(1),
  source: z.enum(["website", "whatsapp", "google"]),
  company: z.string().optional(),
  email: email.optional(),
  phone: phone.optional(),
  teamSize: z.string().optional(),
  campaign: z.string().optional(),
  gclid: z.string().trim().max(255).optional(),
});

export const leadUpdate = z.object({
  name: z.string().min(1).optional(),
  message: z.string().min(1).optional(),
  source: leadSource.optional(),
  company: z.string().nullable().optional(),
  email: email.nullable().optional(),
  phone: phone.nullable().optional(),
  teamSize: z.string().nullable().optional(),
  campaign: z.string().nullable().optional(),
  clientId: z.string().nullable().optional(),
});

export const clientCreate = z.object({
  name: z.string().min(1),
  contact: z.string().min(1),
  email: email.nullable().optional(),
  phone: phone.nullable().optional(),
  users: z.number().int().optional(),
  tier: clientTier.optional(),
  mrr: z.number().optional(),
  stage: clientStage.optional(),
  healthPct: z.number().int().nullable().optional(),
  nextAction: z.string().nullable().optional(),
  sinceLabel: z.string().nullable().optional(),
});

export const clientUpdate = clientCreate.partial();

const quoteService = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  scope: z.string(),
  ppu: z.number(),
  on: z.boolean(),
});

// number/subtotal/vat/total/status are server-owned: absent here so Zod
// strips any client-sent totals — createQuote/updateQuote always recompute
// from services + users.
export const quoteCreate = z.object({
  company: z.string().min(1),
  contact: z.string().min(1),
  email: z.string().nullable().optional(),
  users: z.number().int().min(0),
  durationMonths: z.number().int().min(1),
  services: z.array(quoteService).min(1),
  leadId: z.string().nullable().optional(),
  clientId: z.string().nullable().optional(),
});

// Same shape as create — the form always resubmits the full quote, not a
// partial patch.
export const quoteUpdate = quoteCreate;

export const replyAction = z.object({
  action: z.enum(["approve", "reject", "mark_sent_externally"]),
  text: z.string().trim().min(1, "text cannot be empty").optional(),
});

export const agentSettingsUpdate = z.object({
  thresholdPct: z.number().int().min(50).max(99).optional(),
  channelWhatsapp: z.boolean().optional(),
  channelMeta: z.boolean().optional(),
  channelWebsite: z.boolean().optional(),
  channelEmail: z.boolean().optional(),
  channelGoogle: z.boolean().optional(),
});

const QUOTE_SERVICE_KEYS = QUOTE_SERVICES.map((s) => s.key);

export const replySettingsUpdate = z
  .object({
    signature: z.string().max(2000).optional(),
    subject: z.string().min(1).max(200).optional(),
    agentGuidance: z.string().max(2000).optional(),
    serviceIntros: z.record(z.string(), z.string().max(500)).optional(),
  })
  .superRefine((val, ctx) => {
    for (const key of Object.keys(val.serviceIntros ?? {})) {
      if (!QUOTE_SERVICE_KEYS.includes(key as (typeof QUOTE_SERVICE_KEYS)[number])) {
        ctx.addIssue({ code: "custom", message: `Unknown quote service key: ${key}`, path: ["serviceIntros", key] });
      }
    }
  });

export type LeadCreateInput = z.infer<typeof leadCreate>;
export type EnquiryCreateInput = z.infer<typeof enquiryCreate>;
export type LeadUpdateInput = z.infer<typeof leadUpdate>;
export type ClientCreateInput = z.infer<typeof clientCreate>;
export type ClientUpdateInput = z.infer<typeof clientUpdate>;
export type QuoteCreateInput = z.infer<typeof quoteCreate>;
export type QuoteUpdateInput = z.infer<typeof quoteUpdate>;
export type ReplyActionInput = z.infer<typeof replyAction>;
export type AgentSettingsUpdateInput = z.infer<typeof agentSettingsUpdate>;
export type ReplySettingsUpdateInput = z.infer<typeof replySettingsUpdate>;
