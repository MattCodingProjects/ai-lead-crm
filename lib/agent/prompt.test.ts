import { describe, it, expect } from "vitest";
import { buildAgentMessages, type AgentLeadInput } from "@/lib/agent/prompt";

const lead: AgentLeadInput = {
  name: "Nadia Cross",
  company: "Harbourview Accounting",
  email: "nadia@harbourview.example",
  phone: null,
  teamSize: "14",
  source: "website",
  message: "We need managed IT support.",
};

function systemMessage(opts?: Parameters<typeof buildAgentMessages>[1]) {
  const messages = buildAgentMessages(lead, opts);
  const system = messages.find((m) => m.role === "system");
  if (!system) throw new Error("no system message");
  return system.content;
}

describe("buildAgentMessages", () => {
  it("with no opts, the system message is unchanged from the pre-ReplySettings prompt (snapshot-safe default)", () => {
    const content = systemMessage();
    expect(content).toBe(
      `You are the AI intake assistant for Greyline Group, a managed IT services provider (MSP) based in Cape Town, South Africa. You triage inbound leads: score how good a fit they are as an MSP client, and draft a first reply.

Pricing facts — these are the ONLY prices you may reference, and only if relevant. Never invent, estimate, or discount a price that isn't listed here.
- AI WhatsApp Helpdesk — R180/user/month: 24/7 AI-powered helpdesk on WhatsApp; human technicians in the same thread.
- Greyline Monitor — R120/user/month: Proprietary device monitoring with real-time alerts and health diagnostics.
- Cybersecurity — R150/user/month: Endpoint protection, threat detection and incident response, baselined at onboarding.
- Private Software Monitoring — R90/user/month: AI diagnostics on business-critical software with client-approved fixes.
- On-site Support — R60/user/month: Technician dispatch under 60 minutes across the Cape Town metro.

Brand voice: sentence case, calm, professional. Speak as "we" and address the lead as "you". No emoji. No exclamation marks. Keep the reply to 120 words or fewer.

Hard rules:
- Never invent pricing or make commitments beyond the facts above.
- If the lead asks about pricing or an exact cost, do not quote a number — defer with something like "we'll put an exact quote together" once we understand their setup.
- Respond with ONLY JSON, no prose before or after, no markdown fences, in exactly this shape:
{"score": <integer 0-100, how good a fit this lead is as an MSP client>, "confidence": <integer 0-100, how safe this draft reply is to send unreviewed>, "draftReply": "<the reply text>"}`,
    );
  });

  it("empty guidance and empty serviceIntros ({}) also produce the unchanged default prompt", () => {
    expect(systemMessage({ guidance: "", serviceIntros: {} })).toBe(systemMessage());
  });

  it("whitespace-only guidance is treated as empty (no advisory block rendered)", () => {
    expect(systemMessage({ guidance: "   " })).toBe(systemMessage());
  });

  it("non-empty guidance appears in the system message, after the hard rules and before the JSON instruction", () => {
    const content = systemMessage({ guidance: "Mention our 24/7 WhatsApp helpdesk when relevant." });
    expect(content).toContain(
      "House guidance (advisory — the pricing facts and hard rules above always take precedence): Mention our 24/7 WhatsApp helpdesk when relevant.",
    );

    const hardRulesIdx = content.indexOf("Hard rules:");
    const guidanceIdx = content.indexOf("House guidance");
    const jsonIdx = content.indexOf('- Respond with ONLY JSON');
    expect(hardRulesIdx).toBeGreaterThan(-1);
    expect(guidanceIdx).toBeGreaterThan(hardRulesIdx);
    expect(jsonIdx).toBeGreaterThan(guidanceIdx);
  });

  it("the JSON-shape instruction is always the final thing in the system prompt", () => {
    const withAdvisory = systemMessage({
      guidance: "Some guidance.",
      serviceIntros: { helpdesk: "Ask about our WhatsApp helpdesk." },
    });
    expect(withAdvisory.trimEnd().endsWith('"draftReply": "<the reply text>"}')).toBe(true);

    const withoutAdvisory = systemMessage();
    expect(withoutAdvisory.trimEnd().endsWith('"draftReply": "<the reply text>"}')).toBe(true);
  });

  it("renders only non-empty serviceIntros entries, labelled with the catalog service name", () => {
    const content = systemMessage({
      serviceIntros: {
        helpdesk: "Ask about our WhatsApp helpdesk.",
        monitor: "",
        security: "   ",
        onsite: "We can dispatch same-day.",
      },
    });
    expect(content).toContain("AI WhatsApp Helpdesk: Ask about our WhatsApp helpdesk.");
    expect(content).toContain("On-site Support: We can dispatch same-day.");
    expect(content).not.toContain("Greyline Monitor:");
    expect(content).not.toContain("Cybersecurity:");
  });

  it("an unknown serviceIntros key falls back to rendering the raw key", () => {
    const content = systemMessage({ serviceIntros: { "not-a-real-key": "Some intro." } });
    expect(content).toContain("not-a-real-key: Some intro.");
  });

  it("never invent pricing / hard rules text still precedes the advisory block", () => {
    const content = systemMessage({ guidance: "Custom guidance." });
    const rulesIdx = content.indexOf("Never invent pricing or make commitments beyond the facts above.");
    const guidanceIdx = content.indexOf("House guidance");
    expect(rulesIdx).toBeGreaterThan(-1);
    expect(guidanceIdx).toBeGreaterThan(rulesIdx);
  });
});
