import { describe, it, expect } from "vitest";
import { classify, type AgentSettingsLike } from "@/lib/agent/classify";

const settings: AgentSettingsLike = {
  thresholdPct: 85,
  channelMeta: true,
  channelWebsite: true,
  channelWhatsapp: true,
  channelEmail: true,
  channelGoogle: true,
};

describe("classify", () => {
  it("THE rule: whatsapp-source leads are never auto-sent, even at high confidence", () => {
    const result = classify({ source: "whatsapp", email: "lead@example.com" }, 99, settings);
    expect(result).toEqual({ channel: "whatsapp", autoSend: false });
  });

  it("meta lead with email at or above threshold auto-sends", () => {
    const result = classify({ source: "meta", email: "lead@example.com" }, 85, settings);
    expect(result).toEqual({ channel: "email", autoSend: true });
  });

  it("meta lead with email below threshold does not auto-send", () => {
    const result = classify({ source: "meta", email: "lead@example.com" }, 84, settings);
    expect(result).toEqual({ channel: "email", autoSend: false });
  });

  it("does not auto-send when the channel's source toggle is off, even above threshold", () => {
    const result = classify(
      { source: "meta", email: "lead@example.com" },
      95,
      { ...settings, channelMeta: false },
    );
    expect(result).toEqual({ channel: "email", autoSend: false });
  });

  it("a website lead without an email is treated as whatsapp channel, never auto-sent", () => {
    const result = classify({ source: "website", email: null }, 95, settings);
    expect(result).toEqual({ channel: "whatsapp", autoSend: false });
  });

  it("referral source maps to the channelEmail toggle", () => {
    const off = classify(
      { source: "referral", email: "lead@example.com" },
      95,
      { ...settings, channelEmail: false },
    );
    expect(off).toEqual({ channel: "email", autoSend: false });

    const on = classify(
      { source: "referral", email: "lead@example.com" },
      95,
      { ...settings, channelEmail: true },
    );
    expect(on).toEqual({ channel: "email", autoSend: true });
  });

  it("google lead with email at threshold auto-sends when channelGoogle is on", () => {
    const result = classify({ source: "google", email: "lead@example.com" }, 85, settings);
    expect(result).toEqual({ channel: "email", autoSend: true });
  });

  it("google lead does not auto-send when channelGoogle is off, even above threshold", () => {
    const result = classify(
      { source: "google", email: "lead@example.com" },
      99,
      { ...settings, channelGoogle: false },
    );
    expect(result).toEqual({ channel: "email", autoSend: false });
  });
});
