import { requireUser } from "@/lib/auth/guard";
import { logActivity } from "@/lib/activity";
import { leadCreate } from "@/lib/validation";
import { listLeads, createLead, getLead } from "@/lib/repos/leads";
import { runAgentForLead } from "@/lib/agent/run";
import { Prisma } from "@prisma/client";

export async function GET(request: Request) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const p = new URL(request.url).searchParams;
  const rows = await listLeads({
    source: p.get("source") ?? undefined,
    status: p.get("status") ?? undefined,
    search: p.get("search") ?? undefined,
  });
  return Response.json(rows);
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = leadCreate.safeParse(body);
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues }, { status: 400 });

  let created;
  try {
    created = await createLead(parsed.data);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return Response.json({ error: "duplicate", fields: (e.meta as { target?: unknown })?.target }, { status: 409 });
    throw e;
  }

  await logActivity({
    kind: "lead_created",
    summary: `created lead ${created.name} (${created.id})`,
    refType: "lead",
    refId: created.id,
    actor: user.email,
  });

  // runAgentForLead never throws, so this stays safe even if the LLM/parse
  // path fails. Re-read afterwards so the response reflects the agent's work
  // (score, status, draft reply) rather than the pre-agent row.
  await runAgentForLead(created.id);
  const withAgentResult = await getLead(created.id);

  return Response.json(withAgentResult ?? created, { status: 201 });
}
