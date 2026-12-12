import { requireUser } from "@/lib/auth/guard";
import { replySettingsUpdate } from "@/lib/validation";
import { getReplySettings, updateReplySettings } from "@/lib/agent/reply-settings";
import { logActivity } from "@/lib/activity";

export async function GET() {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const settings = await getReplySettings();
  return Response.json(settings);
}

export async function PUT(request: Request) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = replySettingsUpdate.safeParse(body);
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues }, { status: 400 });

  const updated = await updateReplySettings(parsed.data);
  await logActivity({ kind: "reply_settings_updated", summary: "Reply settings updated", actor: user.email });
  return Response.json(updated);
}
