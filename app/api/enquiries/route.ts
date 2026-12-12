import { after } from "next/server";
import { verifyBearer } from "@/lib/integrations/auth";
import { enforceRateLimit, ipFromRequest, type RateCfg } from "@/lib/security/rate-limit";
import { enquiryCreate } from "@/lib/validation";
import { createLead } from "@/lib/repos/leads";
import { runAgentForLead } from "@/lib/agent/run";
import { logActivity } from "@/lib/activity";

// Public-prefix route (see proxy.ts PUBLIC_PREFIXES) — verifyBearer is the
// only auth gate, and it runs before anything else, including rate limiting,
// so an unauthenticated caller never touches the DB or a rate-limit bucket.
const PER_TOKEN_LIMIT: RateCfg = { limit: 30, windowMs: 60_000 };
const PER_IP_LIMIT: RateCfg = { limit: 10, windowMs: 60_000 };

export async function POST(request: Request) {
  const auth = await verifyBearer(request);
  if (!auth) return Response.json({ error: "unauthorized" }, { status: 401 });

  const tokenLimited = enforceRateLimit(`enquiry-token:${auth.tokenName}`, PER_TOKEN_LIMIT);
  if (tokenLimited) return tokenLimited;

  const ipLimited = enforceRateLimit(`enquiry-ip:${ipFromRequest(request)}`, PER_IP_LIMIT);
  if (ipLimited) return ipLimited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "validation", issues: [{ message: "invalid json" }] }, { status: 400 });
  }
  const parsed = enquiryCreate.safeParse(body);
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues }, { status: 400 });

  const created = await createLead(parsed.data);

  await logActivity({
    kind: "lead_created",
    summary: `created lead ${created.name} (${created.id}) via integration ${auth.tokenName}`,
    refType: "lead",
    refId: created.id,
    actor: `integration:${auth.tokenName}`,
  });

  // Deferred via after() so the ~15s LLM call runs after this response
  // flushes rather than holding the caller's request open. runAgentForLead
  // never throws, so this stays safe even if the LLM/parse path fails; the
  // response below reflects the lead's pre-agent state — callers that need
  // the post-agent status (score, reply) should re-fetch the lead.
  after(() => runAgentForLead(created.id));

  return Response.json({ leadId: created.id, status: created.status }, { status: 201 });
}
