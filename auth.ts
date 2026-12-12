import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyCredentials } from "@/lib/auth/verify";
import { jwtCallback, sessionCallback } from "@/lib/auth/callbacks";
import { checkLimit, ipFromRequest, LOGIN_LIMIT } from "@/lib/security/rate-limit";

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 },
  trustHost: true,
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(creds, request) {
        const ip = ipFromRequest(request as unknown as Request);
        if (!checkLimit(`login:${ip}`, LOGIN_LIMIT).ok) return null;
        return verifyCredentials(String(creds?.email ?? ""), String(creds?.password ?? ""));
      },
    }),
  ],
  callbacks: {
    jwt: jwtCallback,
    session: sessionCallback,
  },
});
