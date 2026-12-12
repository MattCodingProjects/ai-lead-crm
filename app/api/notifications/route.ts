import { requireUser } from "@/lib/auth/guard";
import { getNotifications } from "@/lib/repos/notifications";

export async function GET() {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  return Response.json(await getNotifications());
}
