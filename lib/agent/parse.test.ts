import { describe, it, expect } from "vitest";
import { parseAgentJson } from "@/lib/agent/parse";

describe("parseAgentJson", () => {
  it("parses valid JSON", () => {
    const text = '{"score":72,"confidence":90,"draftReply":"Thanks for reaching out, we will follow up shortly."}';
    expect(parseAgentJson(text)).toEqual({
      score: 72,
      confidence: 90,
      draftReply: "Thanks for reaching out, we will follow up shortly.",
    });
  });

  it("extracts JSON wrapped in prose and markdown fences", () => {
    const text = [
      "Sure, here is the assessment:",
      "```json",
      '{"score":60,"confidence":80,"draftReply":"Thanks for your message."}',
      "```",
      "Let me know if you need anything else.",
    ].join("\n");
    expect(parseAgentJson(text)).toEqual({
      score: 60,
      confidence: 80,
      draftReply: "Thanks for your message.",
    });
  });

  it("clamps an out-of-range score to 100", () => {
    const text = '{"score":140,"confidence":95,"draftReply":"Thanks for your message."}';
    expect(parseAgentJson(text)?.score).toBe(100);
  });

  it("clamps an out-of-range confidence to 0", () => {
    const text = '{"score":50,"confidence":-20,"draftReply":"Thanks for your message."}';
    expect(parseAgentJson(text)?.confidence).toBe(0);
  });

  it("returns null for garbage with no braces", () => {
    expect(parseAgentJson("not json at all")).toBeNull();
  });

  it("returns null for malformed JSON", () => {
    expect(parseAgentJson('{"score":50, "confidence":')).toBeNull();
  });

  it("returns null for an empty draftReply", () => {
    const text = '{"score":50,"confidence":80,"draftReply":""}';
    expect(parseAgentJson(text)).toBeNull();
  });

  it("returns null when draftReply is missing", () => {
    const text = '{"score":50,"confidence":80}';
    expect(parseAgentJson(text)).toBeNull();
  });
});
