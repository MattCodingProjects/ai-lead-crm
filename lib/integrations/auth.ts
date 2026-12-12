import { createHash } from "crypto";
import { prisma } from "@/lib/db";

export function hashToken(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

function extractBearer(request: Request): string | null {
  const h = request.headers.get("authorization") ?? request.headers.get("Authorization");
  if (!h) return null;
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? m[1].trim() : null;
}

export const TOKEN_GRACE_MS = 48 * 60 * 60 * 1000;

export async function verifyBearer(request: Request): Promise<{ tokenName: string } | null> {
  const raw = extractBearer(request);
  if (!raw) return null;
  const h = hashToken(raw);
  const graceCutoff = new Date(Date.now() - TOKEN_GRACE_MS);
  const token = await prisma.integrationToken.findFirst({
    where: {
      revokedAt: null,
      OR: [
        { tokenHash: h },
        { previousTokenHash: h, rotatedAt: { gt: graceCutoff } },
      ],
    },
  });
  if (!token) return null;
  await prisma.integrationToken.update({ where: { id: token.id }, data: { lastUsedAt: new Date() } });
  return { tokenName: token.name };
}
