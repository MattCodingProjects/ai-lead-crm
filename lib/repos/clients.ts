import { prisma } from "@/lib/db";
import { Prisma, type Client } from "@prisma/client";
import { toNum } from "@/lib/money";

export type ClientApi = Omit<Client, "mrr"> & { mrr: number };

function toClientApi(client: Client): ClientApi {
  const { mrr, ...rest } = client;
  return { ...rest, mrr: toNum(mrr) };
}

export async function listClients(filters: { stage?: string } = {}): Promise<ClientApi[]> {
  const where: Prisma.ClientWhereInput = {};
  if (filters.stage) where.stage = filters.stage as Prisma.ClientWhereInput["stage"];
  const clients = await prisma.client.findMany({ where, orderBy: { createdAt: "desc" } });
  return clients.map(toClientApi);
}

export async function getClient(id: string): Promise<ClientApi | null> {
  const client = await prisma.client.findUnique({ where: { id } });
  return client ? toClientApi(client) : null;
}

export type ClientCreateData = {
  name: string;
  contact: string;
  email?: string | null;
  phone?: string | null;
  users?: number;
  tier?: Prisma.ClientUncheckedCreateInput["tier"];
  mrr?: number;
  stage?: Prisma.ClientUncheckedCreateInput["stage"];
  healthPct?: number | null;
  nextAction?: string | null;
  sinceLabel?: string | null;
};

export async function createClient(data: ClientCreateData): Promise<ClientApi> {
  const client = await prisma.client.create({ data });
  return toClientApi(client);
}

export type ClientPatch = Partial<{
  name: string;
  contact: string;
  email: string | null;
  phone: string | null;
  users: number;
  tier: Prisma.ClientUncheckedUpdateInput["tier"];
  mrr: number;
  stage: Prisma.ClientUncheckedUpdateInput["stage"];
  healthPct: number | null;
  nextAction: string | null;
  sinceLabel: string | null;
}>;

export async function updateClient(id: string, patch: ClientPatch): Promise<ClientApi | null> {
  try {
    const client = await prisma.client.update({ where: { id }, data: patch });
    return toClientApi(client);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") return null;
    throw e;
  }
}

export async function deleteClient(id: string): Promise<boolean> {
  try {
    await prisma.client.delete({ where: { id } });
    return true;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") return false;
    throw e;
  }
}
