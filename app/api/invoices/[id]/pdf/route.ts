import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { requireUser } from "@/lib/auth/guard";
import { getInvoice } from "@/lib/repos/invoices";
import { InvoicePdf } from "@/lib/pdf/invoice-pdf";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const invoice = await getInvoice(id);
  if (!invoice) return Response.json({ error: "not found" }, { status: 404 });

  const element = createElement(InvoicePdf, { invoice }) as unknown as ReactElement<DocumentProps>;
  const buf = await renderToBuffer(element);

  return new Response(new Uint8Array(buf), {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${invoice.number}.pdf"`,
    },
  });
}
