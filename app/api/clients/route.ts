import { requireUser } from "@/lib/auth/guard";
import { logActivity } from "@/lib/activity";
import { clientCreate } from "@/lib/validation";
import { listClients, createClient } from "@/lib/repos/clients";
import { Prisma } from "@prisma/client";

export async function GET(request: Request) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const p = new URL(request.url).searchParams;
  const rows = await listClients({ stage: p.get("stage") ?? undefined });
  return Response.json(rows);
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = clientCreate.safeParse(body);
  if (!parsed.success) return Response.json({ error: "validation", issues: parsed.error.issues }, { status: 400 });

  let created;
  try {
    created = await createClient(parsed.data);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return Response.json({ error: "duplicate", fields: (e.meta as { target?: unknown })?.target }, { status: 409 });
    throw e;
  }

  await logActivity({
    kind: "client_created",
    summary: `created client ${created.name} (${created.id})`,
    refType: "client",
    refId: created.id,
    actor: user.email,
  });

  return Response.json(created, { status: 201 });
}
