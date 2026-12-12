import { randomBytes } from "crypto";
import type { PrismaClient } from "@prisma/client";
import { hashToken } from "@/lib/integrations/auth";

type Db = Pick<PrismaClient, "integrationToken">;

export async function listTokens(db: Db) {
  return db.integrationToken.findMany({
    select: { name: true, lastUsedAt: true, revokedAt: true, rotatedAt: true },
    orderBy: { name: "asc" },
  });
}

export async function rotateToken(db: Db, name: string): Promise<{ secret: string } | null> {
  const existing = await db.integrationToken.findUnique({ where: { name } });
  if (!existing) return null;
  const secret = randomBytes(32).toString("hex");
  await db.integrationToken.update({
    where: { name },
    data: { previousTokenHash: existing.tokenHash, rotatedAt: new Date(), tokenHash: hashToken(secret), revokedAt: null },
  });
  return { secret };
}

export async function revokeToken(db: Db, name: string): Promise<boolean> {
  const existing = await db.integrationToken.findUnique({ where: { name } });
  if (!existing) return false;
  await db.integrationToken.update({ where: { name }, data: { revokedAt: new Date() } });
  return true;
}
