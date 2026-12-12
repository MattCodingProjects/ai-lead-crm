import { requireUser } from "@/lib/auth/guard";
import { logActivity } from "@/lib/activity";
import { quoteUpdate } from "@/lib/validation";
import { getQuote, updateQuote, deleteQuote, UnknownServiceKeyError } from "@/lib/repos/quotes";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const quote = await getQuote(id);
  if (!quote) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(quote);
}

export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const body = await request.json();
  const parsed = quoteUpdate.safeParse(body);
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues }, { status: 400 });

  let updated;
  try {
    updated = await updateQuote(id, parsed.data);
  } catch (err) {
    if (err instanceof UnknownServiceKeyError) {
      return Response.json({ error: "validation", issues: [{ message: err.message }] }, { status: 400 });
    }
    throw err;
  }
  if (!updated) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(updated);
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const ok = await deleteQuote(id);
  if (!ok) return Response.json({ error: "not found" }, { status: 404 });

  await logActivity({
    kind: "quote_deleted",
    summary: `deleted quote ${id}`,
    refType: "quote",
    refId: id,
    actor: user.email,
  });

  return Response.json({ ok: true });
}
