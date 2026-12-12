import { requireUser } from "@/lib/auth/guard";
import { logActivity } from "@/lib/activity";
import { replyAction } from "@/lib/validation";
import { approveReply, rejectReply, markRepliedExternally } from "@/lib/repos/replies";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const body = await request.json();
  const parsed = replyAction.safeParse(body);
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues }, { status: 400 });

  if (parsed.data.action === "reject") {
    const result = await rejectReply(id);
    if (!result.ok) {
      if (result.reason === "not_found") return Response.json({ error: "not found" }, { status: 404 });
      return Response.json({ error: "already_decided" }, { status: 409 });
    }

    await logActivity({
      kind: "reply_rejected",
      summary: `rejected AI reply for lead ${result.reply.leadId}`,
      refType: "lead",
      refId: result.reply.leadId,
      actor: user.email,
    });

    return Response.json(result.reply);
  }

  if (parsed.data.action === "mark_sent_externally") {
    const result = await markRepliedExternally(id);
    if (!result.ok) {
      if (result.reason === "not_found") return Response.json({ error: "not found" }, { status: 404 });
      return Response.json({ error: "already_decided" }, { status: 409 });
    }

    await logActivity({
      kind: "reply_sent_externally",
      summary: `marked reply for lead ${result.reply.leadId} as sent outside the CRM`,
      refType: "lead",
      refId: result.reply.leadId,
      actor: user.email,
    });

    return Response.json(result.reply);
  }

  const result = await approveReply(id, parsed.data.text);
  if (!result.ok) {
    if (result.reason === "not_found") return Response.json({ error: "not found" }, { status: 404 });
    if (result.reason === "already_decided") return Response.json({ error: "already_decided" }, { status: 409 });
    if (result.reason === "lead_disqualified") return Response.json({ error: "lead_disqualified" }, { status: 409 });
    return Response.json({ error: "send_failed" }, { status: 502 });
  }

  await logActivity({
    kind: "reply_approved",
    summary: `approved AI reply for lead ${result.reply.leadId}`,
    refType: "lead",
    refId: result.reply.leadId,
    actor: user.email,
  });

  return Response.json({ ...result.reply, manualSend: result.manualSend, text: result.text });
}
