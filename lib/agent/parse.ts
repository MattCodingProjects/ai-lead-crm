import { z } from "zod";

export type ParsedAgentReply = {
  score: number;
  confidence: number;
  draftReply: string;
};

function clamp0to100(n: number): number {
  return Math.min(100, Math.max(0, Math.round(n)));
}

const agentJsonSchema = z.object({
  score: z.number().transform(clamp0to100),
  confidence: z.number().transform(clamp0to100),
  draftReply: z.string().min(1),
});

// The LLM is instructed to respond with only JSON, but models sometimes wrap
// it in prose or markdown fences — take the outermost braces and ignore the rest.
export function parseAgentJson(text: string): ParsedAgentReply | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;

  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }

  const parsed = agentJsonSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
