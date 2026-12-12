import { QUOTE_SERVICES, type QuoteServiceKey } from "@/lib/quotes/catalog";
import type { ChatMessage } from "@/lib/agent/llm";

export type AgentLeadInput = {
  name: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  teamSize?: string | null;
  source: string;
  message: string;
};

export type BuildAgentMessagesOpts = {
  guidance?: string;
  serviceIntros?: Record<string, string>;
};

function renderCatalog(): string {
  return QUOTE_SERVICES.map((s) => `- ${s.name} — R${s.ppu}/user/month: ${s.scope}`).join("\n");
}

// Everything up to and including the two non-negotiable pricing rules —
// these stay authoritative and precede any operator-supplied advisory
// content. The JSON-shape instruction is deliberately NOT part of this
// block: it must remain the final thing in the system prompt even when an
// advisory block is inserted after this one (see buildAgentMessages).
const SYSTEM_PROMPT_HEAD = `You are the AI intake assistant for Greyline Group, a managed IT services provider (MSP) based in Cape Town, South Africa. You triage inbound leads: score how good a fit they are as an MSP client, and draft a first reply.

Pricing facts — these are the ONLY prices you may reference, and only if relevant. Never invent, estimate, or discount a price that isn't listed here.
${renderCatalog()}

Brand voice: sentence case, calm, professional. Speak as "we" and address the lead as "you". No emoji. No exclamation marks. Keep the reply to 120 words or fewer.

Hard rules:
- Never invent pricing or make commitments beyond the facts above.
- If the lead asks about pricing or an exact cost, do not quote a number — defer with something like "we'll put an exact quote together" once we understand their setup.`;

const JSON_SHAPE_INSTRUCTION = `- Respond with ONLY JSON, no prose before or after, no markdown fences, in exactly this shape:
{"score": <integer 0-100, how good a fit this lead is as an MSP client>, "confidence": <integer 0-100, how safe this draft reply is to send unreviewed>, "draftReply": "<the reply text>"}`;

const SERVICE_NAME_BY_KEY = new Map(QUOTE_SERVICES.map((s) => [s.key, s.name]));

// Advisory-only: never invents pricing, never overrides the hard rules
// above it. Renders to "" when there's nothing to say, so callers with no
// configured guidance/serviceIntros get the identical prompt as before this
// existed.
function renderAdvisoryBlock(opts?: BuildAgentMessagesOpts): string {
  const sections: string[] = [];

  if (opts?.guidance && opts.guidance.trim() !== "") {
    sections.push(
      `House guidance (advisory — the pricing facts and hard rules above always take precedence): ${opts.guidance}`,
    );
  }

  const introLines = Object.entries(opts?.serviceIntros ?? {})
    .filter(([, intro]) => intro && intro.trim() !== "")
    .map(([key, intro]) => `- ${SERVICE_NAME_BY_KEY.get(key as QuoteServiceKey) ?? key}: ${intro}`);
  if (introLines.length > 0) {
    sections.push(`Service intros (advisory):\n${introLines.join("\n")}`);
  }

  return sections.join("\n\n");
}

function renderLead(lead: AgentLeadInput): string {
  return [
    `Name: ${lead.name}`,
    `Company: ${lead.company ?? "unknown"}`,
    `Email: ${lead.email ?? "not provided"}`,
    `Phone: ${lead.phone ?? "not provided"}`,
    `Team size: ${lead.teamSize ?? "not provided"}`,
    `Source: ${lead.source}`,
    `Message: ${lead.message}`,
  ].join("\n");
}

export function buildAgentMessages(lead: AgentLeadInput, opts?: BuildAgentMessagesOpts): ChatMessage[] {
  const advisory = renderAdvisoryBlock(opts);
  // No advisory content -> byte-identical to the original single-string
  // SYSTEM_PROMPT (a single "\n" between the last hard-rule bullet and the
  // JSON-shape bullet). With advisory content, it's inserted as its own
  // paragraph between the hard rules and the JSON-shape instruction, which
  // stays last either way.
  const systemContent =
    advisory === "" ? `${SYSTEM_PROMPT_HEAD}\n${JSON_SHAPE_INSTRUCTION}` : `${SYSTEM_PROMPT_HEAD}\n\n${advisory}\n\n${JSON_SHAPE_INSTRUCTION}`;

  return [
    { role: "system", content: systemContent },
    {
      role: "user",
      content: `New lead:\n${renderLead(lead)}\n\nScore this lead's fit as an MSP client and draft a reply, following the rules above.`,
    },
  ];
}
