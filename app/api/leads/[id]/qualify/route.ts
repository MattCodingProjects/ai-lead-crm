import { requireUser } from "@/lib/auth/guard";
import { logActivity } from "@/lib/activity";
import { qualifyLead } from "@/lib/repos/leads";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const result = await qualifyLead(id);
  if (!result) return Response.json({ error: "not found" }, { status: 404 });

  await logActivity({
    kind: "lead_qualified",
    summary: `qualified lead ${id} -> client ${result.clientId}`,
    refType: "lead",
    refId: id,
    actor: user.email,
  });

  return Response.json(result);
}
