import { requireUser } from "@/lib/auth/guard";
import { logActivity } from "@/lib/activity";
import { clientUpdate } from "@/lib/validation";
import { getClient, updateClient, deleteClient } from "@/lib/repos/clients";
import { Prisma } from "@prisma/client";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const client = await getClient(id);
  if (!client) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(client);
}

export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const body = await request.json();
  const parsed = clientUpdate.safeParse(body);
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues }, { status: 400 });

  let updated;
  try {
    updated = await updateClient(id, parsed.data);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return Response.json({ error: "duplicate", fields: (e.meta as { target?: unknown })?.target }, { status: 409 });
    throw e;
  }
  if (!updated) return Response.json({ error: "not found" }, { status: 404 });

  await logActivity({
    kind: "client_updated",
    summary: `updated client ${updated.name} (${updated.id})`,
    refType: "client",
    refId: updated.id,
    actor: user.email,
  });

  return Response.json(updated);
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const ok = await deleteClient(id);
  if (!ok) return Response.json({ error: "not found" }, { status: 404 });

  await logActivity({
    kind: "client_deleted",
    summary: `deleted client ${id}`,
    refType: "client",
    refId: id,
    actor: user.email,
  });

  return Response.json({ ok: true });
}
