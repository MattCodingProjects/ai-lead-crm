import { requireUser } from "@/lib/auth/guard";
import { listInvoices } from "@/lib/repos/invoices";

export async function GET() {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const rows = await listInvoices();
  return Response.json(rows);
}
