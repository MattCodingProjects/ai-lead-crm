export type RateCfg = { limit: number; windowMs: number };

export const LOGIN_LIMIT: RateCfg = { limit: 10, windowMs: 60_000 };
export const INTEGRATION_LIMIT: RateCfg = { limit: 120, windowMs: 60_000 };

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function checkLimit(key: string, cfg: RateCfg, now: number = Date.now()): { ok: boolean; retryAfterMs: number } {
  const b = buckets.get(key);
  if (!b || now >= b.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + cfg.windowMs });
    return { ok: true, retryAfterMs: 0 };
  }
  if (b.count < cfg.limit) {
    b.count += 1;
    return { ok: true, retryAfterMs: 0 };
  }
  return { ok: false, retryAfterMs: b.resetAt - now };
}

export function enforceRateLimit(key: string, cfg: RateCfg, now: number = Date.now()): Response | null {
  const r = checkLimit(key, cfg, now);
  if (r.ok) return null;
  return new Response(JSON.stringify({ error: "rate limited" }), {
    status: 429,
    headers: { "content-type": "application/json", "Retry-After": String(Math.ceil(r.retryAfterMs / 1000)) },
  });
}

export function ipFromRequest(request: Request): string {
  // Production sits behind Cloudflare, so the transport peer is a Cloudflare edge IP and the
  // real client arrives in CF-Connecting-IP — which Cloudflare sets and overwrites, so a
  // client-supplied value can't survive the edge. Prefer it so per-client rate-limit buckets
  // (login flood, per-IP integration) key off the real caller instead of a few edge IPs.
  // Fall back to the standard proxy headers for non-Cloudflare paths (local dev, direct hits).
  const cf = request.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
