import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { requireUser } from "@/lib/auth/guard";
import { getQuote } from "@/lib/repos/quotes";
import { QuotePdf } from "@/lib/pdf/quote-pdf";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const quote = await getQuote(id);
  if (!quote) return Response.json({ error: "not found" }, { status: 404 });

  const element = createElement(QuotePdf, { quote }) as unknown as ReactElement<DocumentProps>;
  const buf = await renderToBuffer(element);

  return new Response(new Uint8Array(buf), {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${quote.number}.pdf"`,
    },
  });
}
