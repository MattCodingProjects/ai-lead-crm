import { requireUser } from "@/lib/auth/guard";
import { logActivity } from "@/lib/activity";
import { leadUpdate } from "@/lib/validation";
import { getLead, updateLead, deleteLead } from "@/lib/repos/leads";
import { Prisma } from "@prisma/client";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const lead = await getLead(id);
  if (!lead) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(lead);
}

export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const body = await request.json();
  const parsed = leadUpdate.safeParse(body);
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues }, { status: 400 });

  let updated;
  try {
    updated = await updateLead(id, parsed.data);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return Response.json({ error: "duplicate", fields: (e.meta as { target?: unknown })?.target }, { status: 409 });
    throw e;
  }
  if (!updated) return Response.json({ error: "not found" }, { status: 404 });

  await logActivity({
    kind: "lead_updated",
    summary: `updated lead ${updated.name} (${updated.id})`,
    refType: "lead",
    refId: updated.id,
    actor: user.email,
  });

  return Response.json(updated);
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const ok = await deleteLead(id);
  if (!ok) return Response.json({ error: "not found" }, { status: 404 });

  await logActivity({
    kind: "lead_deleted",
    summary: `deleted lead ${id}`,
    refType: "lead",
    refId: id,
    actor: user.email,
  });

  return Response.json({ ok: true });
}
