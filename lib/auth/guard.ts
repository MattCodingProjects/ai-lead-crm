import { auth } from "@/auth";

export type SessionUser = { id: string; email: string; name: string };

export async function requireUser(): Promise<SessionUser | null> {
  const session = await auth();
  const u = session?.user;
  if (!u?.id) return null;
  return { id: u.id, email: u.email ?? "", name: u.name ?? "" };
}
