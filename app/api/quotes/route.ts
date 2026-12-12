import { requireUser } from "@/lib/auth/guard";
import { logActivity } from "@/lib/activity";
import { quoteCreate } from "@/lib/validation";
import { listQuotes, createQuote, UnknownServiceKeyError } from "@/lib/repos/quotes";

export async function GET() {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const rows = await listQuotes();
  return Response.json(rows);
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = quoteCreate.safeParse(body);
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues }, { status: 400 });

  let created;
  try {
    created = await createQuote(parsed.data);
  } catch (err) {
    if (err instanceof UnknownServiceKeyError) {
      return Response.json({ error: "validation", issues: [{ message: err.message }] }, { status: 400 });
    }
    throw err;
  }

  await logActivity({
    kind: "quote_created",
    summary: `created quote ${created.number} for ${created.company}`,
    refType: "quote",
    refId: created.id,
    actor: user.email,
  });

  return Response.json(created, { status: 201 });
}
