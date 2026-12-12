import { requireUser } from "@/lib/auth/guard";
import { globalSearch } from "@/lib/repos/search";

export async function GET(request: Request) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const q = new URL(request.url).searchParams.get("q") ?? "";
  const results = await globalSearch(q);
  return Response.json(results);
}
