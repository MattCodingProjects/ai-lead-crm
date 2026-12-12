import { requireUser } from "@/lib/auth/guard";
import { getAgentQueue } from "@/lib/repos/agent-queue";

export async function GET() {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const data = await getAgentQueue();
  return Response.json(data);
}
