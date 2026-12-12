import { describe, it, expect } from "vitest";
import { checkLimit, enforceRateLimit, ipFromRequest, LOGIN_LIMIT } from "@/lib/security/rate-limit";

describe("checkLimit", () => {
  it("allows up to the limit, then denies within the window, then resets", () => {
    const cfg = { limit: 3, windowMs: 1000 };
    const k = "t:reset";
    for (let i = 0; i < 3; i++) expect(checkLimit(k, cfg, 0).ok).toBe(true);
    const denied = checkLimit(k, cfg, 500);
    expect(denied.ok).toBe(false);
    expect(denied.retryAfterMs).toBe(500); // window ends at 1000, now 500
    expect(checkLimit(k, cfg, 1000).ok).toBe(true); // new window
  });
});

describe("enforceRateLimit", () => {
  it("returns null under the limit and a 429 with Retry-After over it", async () => {
    const cfg = { limit: 1, windowMs: 2000 };
    const k = "t:enforce";
    expect(enforceRateLimit(k, cfg, 0)).toBeNull();
    const res = enforceRateLimit(k, cfg, 0)!;
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("2"); // ceil(2000/1000)
    expect(await res.json()).toEqual({ error: "rate limited" });
  });
});

describe("ipFromRequest", () => {
  it("reads the first x-forwarded-for hop, else a fallback", () => {
    expect(ipFromRequest(new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" } }))).toBe("1.2.3.4");
    expect(ipFromRequest(new Request("http://x"))).toBe("unknown");
  });
  it("prefers cf-connecting-ip over the proxy headers (behind Cloudflare)", () => {
    // Cloudflare sets/overwrites CF-Connecting-IP with the true client IP; without this
    // the login/integration limiter buckets by the handful of Cloudflare edge IPs in XFF.
    expect(
      ipFromRequest(
        new Request("http://x", {
          headers: {
            "cf-connecting-ip": "9.9.9.9",
            "x-forwarded-for": "1.2.3.4, 5.6.7.8",
            "x-real-ip": "7.7.7.7",
          },
        }),
      ),
    ).toBe("9.9.9.9");
  });
  it("falls back x-forwarded-for → x-real-ip → constant when cf-connecting-ip is absent", () => {
    expect(ipFromRequest(new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4" } }))).toBe("1.2.3.4");
    expect(ipFromRequest(new Request("http://x", { headers: { "x-real-ip": "7.7.7.7" } }))).toBe("7.7.7.7");
    expect(ipFromRequest(new Request("http://x"))).toBe("unknown");
  });
  it("keys distinctly so LOGIN_LIMIT is exported", () => {
    expect(LOGIN_LIMIT.limit).toBeGreaterThan(0);
  });
});
