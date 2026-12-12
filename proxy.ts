import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PREFIXES = ["/login", "/api/auth", "/api/enquiries", "/api/integrations"];

export function isPublic(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // Next runtime needs inline/eval
  "style-src 'self' 'unsafe-inline'",                // Tailwind/inline styles
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export function withSecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.headers.set("Content-Security-Policy", CSP);
  return res;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublic(pathname)) return withSecurityHeaders(NextResponse.next());

  const hasSession =
    request.cookies.has("authjs.session-token") ||
    request.cookies.has("__Secure-authjs.session-token");
  if (hasSession) return withSecurityHeaders(NextResponse.next());

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return withSecurityHeaders(NextResponse.json({ error: "unauthorized" }, { status: 401 }) as unknown as NextResponse);
  }
  return withSecurityHeaders(NextResponse.redirect(new URL("/login", request.url)));
}

// Matcher: exclude ONLY real static-asset locations, not arbitrary paths ending in an
// image extension (the M0-flagged bypass). Static files live under _next and public/;
// _next/static, _next/image, and favicon.ico cover the framework assets.
//
// NOTE: files served from public/ (e.g. a logo) now transit this proxy and will
// redirect for unauthenticated users unless the route is under PUBLIC_PREFIXES above.
// Any asset referenced on a public page (/login, etc.) must live under _next/static,
// be listed in PUBLIC_PREFIXES, or be added to the matcher exclusions below.
//
// brand/ is excluded here: the /login and /logout cards render public/brand/*.jpeg
// for a logged-out visitor, so those assets must never bounce through the session
// gate (they'd 307 to /login and render as a broken image).
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/).*)"],
};
