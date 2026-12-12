import { after } from "next/server";
import { verifyMetaSignature, ingestMetaLead } from "@/lib/integrations/meta";
import { runAgentForLead } from "@/lib/agent/run";

// Public-prefix route (see proxy.ts PUBLIC_PREFIXES: /api/integrations) —
// verifyMetaSignature is the only auth gate for POST. GET is the Meta
// subscription handshake, gated on the verify token instead.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge") ?? "";

  const verifyToken = process.env.META_VERIFY_TOKEN;
  if (verifyToken && mode === "subscribe" && token === verifyToken) {
    return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  // Raw body text FIRST — signature is computed over the exact bytes Meta
  // sent, so parsing before verifying would let a re-serialized body pass
  // verification against a payload that was never actually signed.
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyMetaSignature(rawBody, signature)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch (err) {
    // Meta signed this body, so it's a legitimate delivery even if malformed
    // — 200 it so Meta doesn't retry a payload that will never parse, but
    // flag it since it's unexpected.
    console.warn("[meta-webhook] signed body was not valid JSON:", err);
    return Response.json({ received: true }, { status: 200 });
  }

  const entries = Array.isArray((payload as { entry?: unknown })?.entry)
    ? (payload as { entry: unknown[] }).entry
    : [];

  for (const entry of entries) {
    const changes = Array.isArray((entry as { changes?: unknown })?.changes)
      ? (entry as { changes: unknown[] }).changes
      : [];
    for (const change of changes) {
      const c = change as { field?: string; value?: { leadgen_id?: string } };
      if (c?.field !== "leadgen") continue;
      const leadgenId = c.value?.leadgen_id;
      if (!leadgenId) continue;
      try {
        const result = await ingestMetaLead(leadgenId);
        // Only a freshly-created lead needs scoring — a re-delivery of a
        // leadgen id already ingested must not re-run the agent. Deferred
        // via after() so the ~15s LLM call happens after this 200 flushes,
        // instead of holding the response (and Meta's delivery window) open.
        if (result.created) {
          after(() => runAgentForLead(result.leadId));
        }
      } catch (err) {
        // One bad change must not fail the whole batch — Meta retries
        // non-200 responses for the *entire* delivery, and ingestion is
        // idempotent, so isolate the failure and keep processing the rest.
        console.error(`[meta-webhook] ingest failed for leadgen ${leadgenId}:`, err);
      }
    }
  }

  return Response.json({ received: true }, { status: 200 });
}
