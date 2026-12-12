import { createHmac, timingSafeEqual } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { createLead, type LeadCreateData } from "@/lib/repos/leads";
import { logActivity } from "@/lib/activity";

const GRAPH_BASE = "https://graph.facebook.com/v21.0";

// Same constant-time pattern as lib/integrations/auth.ts verifyHmac — Meta
// variant: secret META_APP_SECRET, header X-Hub-Signature-256, "sha256=<hex>"
// over the RAW request body. Fail-closed on every malformed input.
export function verifyMetaSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.META_APP_SECRET;
  if (!secret || !signatureHeader) return false;
  const m = /^sha256=([0-9a-f]+)$/i.exec(signatureHeader.trim());
  if (!m) return false;
  const provided = Buffer.from(m[1].toLowerCase(), "hex");
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

export type MetaFieldDatum = { name: string; values: string[] };

export type MetaLeadgen = {
  id: string;
  created_time?: string;
  campaign_name?: string;
  field_data: MetaFieldDatum[];
};

// Case-insensitive over common Meta instant-form field keys.
const FIELD_MAP: Record<string, "name" | "email" | "phone" | "company" | "teamSize"> = {
  full_name: "name",
  name: "name",
  email: "email",
  phone_number: "phone",
  phone: "phone",
  company_name: "company",
  company: "company",
  team_size: "teamSize",
  number_of_employees: "teamSize",
};

// Words that must render fully uppercase rather than title-cased. "it" is
// deliberately here: these labels are built from lead-form question keys we
// author ourselves, where a bare "it" is always the industry, never the
// pronoun — a question phrased with "it" as a pronoun would title-case to
// "It", which is wrong for every key we ship.
const ACRONYMS = new Set(["it", "ai", "crm", "msp", "sla", "vpn"]);

function humanizeFieldName(name: string): string {
  const words = name.replace(/[_-]+/g, " ").trim().split(/\s+/).filter(Boolean);
  return words
    .map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export function mapMetaLead(leadgen: MetaLeadgen): LeadCreateData {
  const mapped: Partial<Record<"name" | "email" | "phone" | "company" | "teamSize", string>> = {};
  const remaining: { label: string; answer: string }[] = [];

  for (const datum of leadgen.field_data ?? []) {
    const key = datum.name?.trim().toLowerCase();
    const target = key ? FIELD_MAP[key] : undefined;
    const answer = (datum.values ?? []).join(", ");
    if (target) {
      mapped[target] = answer;
    } else {
      remaining.push({ label: humanizeFieldName(datum.name ?? ""), answer });
    }
  }

  // name is required by createLead; Meta instant forms don't always include
  // a name-shaped field (e.g. a form that only asks custom questions), so we
  // fall back to a deterministic, identifiable placeholder rather than
  // rejecting the lead outright — a human can fix the name later, but the
  // lead itself must never be lost.
  const name = mapped.name?.trim() || `Meta lead ${leadgen.id}`;

  const message =
    remaining.length > 0
      ? remaining.map((r) => `${r.label}: ${r.answer}`).join("\n")
      : "(no message — Meta instant form)";

  return {
    name,
    message,
    source: "meta",
    company: mapped.company ?? null,
    email: mapped.email ?? null,
    phone: mapped.phone ?? null,
    teamSize: mapped.teamSize ?? null,
    campaign: leadgen.campaign_name ?? null,
    metaLeadgenId: leadgen.id,
  };
}

export type IngestResult = { created: boolean; leadId: string };

// Shared by the webhook (single leadgen fetched by id) and the poller (rows
// already returned in bulk) — both funnel through this one map + idempotent
// create path so there is exactly one place that decides what "already
// ingested" means. This function does NOT run the agent itself: the agent
// call (~15s LLM round-trip) belongs to the caller, because the two callers
// need it scheduled differently — the webhook route defers it via
// `after()` so the HTTP response returns first, while the poller script
// (which runs outside any request scope, so `after()` isn't available to
// it) just awaits it inline. Callers use `created` to decide whether to run
// the agent at all — an already-ingested lead must not be re-scored.
export async function ingestMetaLeadgen(leadgen: MetaLeadgen): Promise<IngestResult> {
  const data = mapMetaLead(leadgen);

  const existing = await prisma.lead.findUnique({ where: { metaLeadgenId: data.metaLeadgenId! } });
  if (existing) return { created: false, leadId: existing.id };

  try {
    const lead = await createLead(data);
    await logActivity({
      kind: "lead_created",
      summary: `created lead ${lead.name} (${lead.id}) via integration meta`,
      refType: "lead",
      refId: lead.id,
      actor: "integration:meta",
    });
    return { created: true, leadId: lead.id };
  } catch (err) {
    // Race: two ingests (webhook + poller, or two retried webhook deliveries)
    // for the same leadgen id landed concurrently. The unique constraint on
    // metaLeadgenId caught it — refetch and return the winner's row rather
    // than throwing, so the caller sees a normal idempotent skip.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const winner = await prisma.lead.findUnique({ where: { metaLeadgenId: data.metaLeadgenId! } });
      if (winner) return { created: false, leadId: winner.id };
    }
    throw err;
  }
}

export async function ingestMetaLead(leadgenId: string): Promise<IngestResult> {
  const accessToken = process.env.META_PAGE_ACCESS_TOKEN;
  const url = `${GRAPH_BASE}/${leadgenId}?fields=field_data,created_time,campaign_name&access_token=${accessToken}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Meta graph fetch failed for leadgen ${leadgenId}: ${res.status}`);
  }
  const body = (await res.json()) as Omit<MetaLeadgen, "id"> & { id?: string };
  return ingestMetaLeadgen({ ...body, id: body.id ?? leadgenId });
}
