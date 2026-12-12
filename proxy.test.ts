// @vitest-environment node
import { describe, it, expect } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { proxy, withSecurityHeaders, isPublic } from "@/proxy";

function reqFor(path: string, withCookie = false) {
  const r = new NextRequest(`http://localhost:3000${path}`);
  if (withCookie) r.cookies.set("authjs.session-token", "x");
  return r;
}

describe("proxy gate", () => {
  it("lets /login, /api/auth, /api/enquiries, /api/integrations through without a cookie", () => {
    for (const p of ["/login", "/api/auth/session", "/api/enquiries/website", "/api/integrations/chatbot/tickets"]) {
      const res = proxy(reqFor(p));
      expect(res.status).toBe(200);
    }
  });

  it("redirects pages to /login without a cookie", () => {
    const res = proxy(reqFor("/dashboard"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login");
  });

  it("401s API routes without a cookie", () => {
    const res = proxy(reqFor("/api/jobs"));
    expect(res.status).toBe(401);
  });

  it("does not treat lookalike paths as public", () => {
    expect(proxy(reqFor("/loginhistory")).status).toBe(307);
    expect(proxy(reqFor("/api/authorize")).status).toBe(401);
    expect(proxy(reqFor("/api/enquiriesAdmin")).status).toBe(401);
    expect(proxy(reqFor("/api/integrationsAdmin")).status).toBe(401);
  });

  it("passes requests that carry a session cookie", () => {
    expect(proxy(reqFor("/dashboard", true)).status).toBe(200);
    expect(proxy(reqFor("/api/jobs", true)).status).toBe(200);
  });
});

describe("withSecurityHeaders", () => {
  it("stamps the security header set", () => {
    const res = withSecurityHeaders(NextResponse.next());
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=");
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(res.headers.get("Permissions-Policy")).toContain("camera=()");
  });
});

describe("isPublic", () => {
  it("exempts only the four public prefixes, not extension-lookalike routes", () => {
    expect(isPublic("/login")).toBe(true);
    expect(isPublic("/api/auth/callback")).toBe(true);
    expect(isPublic("/api/enquiries/website")).toBe(true);
    expect(isPublic("/api/integrations/chatbot/tickets")).toBe(true);
    expect(isPublic("/api/anything.png")).toBe(false); // the closed bypass edge
    expect(isPublic("/customers")).toBe(false);
  });
});
