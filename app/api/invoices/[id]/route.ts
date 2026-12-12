import { requireUser } from "@/lib/auth/guard";
import { logActivity } from "@/lib/activity";
import { deleteInvoice } from "@/lib/repos/invoices";

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const ok = await deleteInvoice(id);
  if (!ok) return Response.json({ error: "not found" }, { status: 404 });

  await logActivity({
    kind: "invoice_deleted",
    summary: `deleted invoice ${id}`,
    refType: "invoice",
    refId: id,
    actor: user.email,
  });

  return Response.json({ ok: true });
}
