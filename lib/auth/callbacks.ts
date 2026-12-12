import type { JWT } from "next-auth/jwt";
import type { Session } from "next-auth";
import { prisma } from "@/lib/db";

export const JWT_RECHECK_MS = 5 * 60 * 1000;

export type ActiveCheck = (id: string) => Promise<{ active: boolean } | null>;

export function makeJwtCallback(check: ActiveCheck, recheckMs: number = JWT_RECHECK_MS) {
  return async function jwt({ token, user }: { token: JWT; user?: unknown }): Promise<JWT> {
    if (user) {
      token.id = (user as { id: string }).id;
      token.checkedAt = Date.now();
      token.invalid = false;
      return token;
    }
    const checkedAt = token.checkedAt ?? 0;
    if (Date.now() - checkedAt < recheckMs) return token; // throttle: skip db
    const id = token.id;
    if (id) {
      const u = await check(id);
      token.invalid = !u || !u.active;
      token.checkedAt = Date.now();
    }
    return token;
  };
}

const defaultCheck: ActiveCheck = (id) =>
  prisma.user.findUnique({ where: { id }, select: { active: true } });

export const jwtCallback = makeJwtCallback(defaultCheck);

export function sessionCallback({ session, token }: { session: Session; token: JWT }): Session {
  if (token.invalid) {
    if (session.user) session.user.id = undefined as unknown as string;
    return session;
  }
  if (session.user) {
    session.user.id = token.id as string;
  }
  return session;
}
