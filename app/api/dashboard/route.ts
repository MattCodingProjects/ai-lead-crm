import { requireUser } from "@/lib/auth/guard";
import { getDashboardData } from "@/lib/repos/dashboard";

export async function GET() {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  return Response.json(await getDashboardData());
}
