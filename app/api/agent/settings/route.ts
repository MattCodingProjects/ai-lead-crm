import { requireUser } from "@/lib/auth/guard";
import { agentSettingsUpdate } from "@/lib/validation";
import { getSettings, updateSettings } from "@/lib/agent/settings";

export async function GET() {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const settings = await getSettings();
  return Response.json(settings);
}

export async function PUT(request: Request) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = agentSettingsUpdate.safeParse(body);
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues }, { status: 400 });

  const updated = await updateSettings(parsed.data);
  return Response.json(updated);
}
