import { requireUser } from "@/lib/auth/guard";
import { logActivity } from "@/lib/activity";
import { updateLead } from "@/lib/repos/leads";

// Dedicated action endpoint: the generic PUT /api/leads/[id] strips `status`
// (server-owned, see lib/validation.ts) so status transitions go through
// endpoints like this one instead of the general-purpose update.
export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const updated = await updateLead(id, { status: "disqualified" });
  if (!updated) return Response.json({ error: "not found" }, { status: 404 });

  await logActivity({
    kind: "lead_disqualified",
    summary: `disqualified lead ${updated.name} (${updated.id})`,
    refType: "lead",
    refId: updated.id,
    actor: user.email,
  });

  return Response.json(updated);
}
