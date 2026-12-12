export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

// OpenAI-compatible chat-completions seam. Swappable provider by env only
// (LLM_BASE_URL / LLM_API_KEY / LLM_MODEL) — currently Anthropic (api.anthropic.com,
// claude-haiku-4-5) in production.
export async function callLlm(messages: ChatMessage[]): Promise<string> {
  const baseUrl = process.env.LLM_BASE_URL;
  const apiKey = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL;

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.4,
      max_tokens: 600,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`LLM request failed: ${res.status} ${res.statusText}`);
  }

  const data = (await res.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0].message.content;
}
