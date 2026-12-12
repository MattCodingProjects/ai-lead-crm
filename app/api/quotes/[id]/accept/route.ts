import { requireUser } from "@/lib/auth/guard";
import { acceptQuote, QuoteNotFoundError } from "@/lib/invoices/accept";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;

  try {
    const result = await acceptQuote(id, user.email);
    return Response.json(result);
  } catch (err) {
    if (err instanceof QuoteNotFoundError) return Response.json({ error: "not_found" }, { status: 404 });
    throw err;
  }
}
