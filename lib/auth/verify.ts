import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/passwords";

export type SafeUser = { id: string; email: string; name: string };

// Precomputed once per process; compared against on the miss path so an unknown
// email costs the same bcrypt work as a wrong password (no email-enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync("greyline-timing-dummy", 12);

export async function verifyCredentials(email: string, password: string): Promise<SafeUser | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !password) return null;
  const user = await prisma.user.findUnique({ where: { email: normalized } });
  if (!user || !user.active) {
    await verifyPassword(password, DUMMY_HASH); // constant-time miss path; result discarded
    return null;
  }
  if (!(await verifyPassword(password, user.passwordHash))) return null;
  return { id: user.id, email: user.email, name: user.name };
}
