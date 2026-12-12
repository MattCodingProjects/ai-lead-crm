// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const requireUserMock = vi.fn();
vi.mock("@/lib/auth/guard", () => ({ requireUser: () => requireUserMock() }));
vi.mock("@/lib/repos/leads", () => ({ listLeads: vi.fn(), createLead: vi.fn() }));
vi.mock("@/lib/repos/clients", () => ({ listClients: vi.fn(), createClient: vi.fn() }));
vi.mock("@/lib/repos/quotes", () => ({ listQuotes: vi.fn(), getQuote: vi.fn() }));
vi.mock("@/lib/activity", () => ({ logActivity: vi.fn() }));

beforeEach(() => requireUserMock.mockReset());

describe("route auth guard", () => {
  it("GET /api/leads returns 401 when unauthenticated", async () => {
    requireUserMock.mockResolvedValue(null);
    const { GET } = await import("@/app/api/leads/route");
    const res = await GET(new Request("http://localhost/api/leads"));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("GET /api/clients returns 401 when unauthenticated", async () => {
    requireUserMock.mockResolvedValue(null);
    const { GET } = await import("@/app/api/clients/route");
    const res = await GET(new Request("http://localhost/api/clients"));
    expect(res.status).toBe(401);
  });

  it("GET /api/quotes returns 401 when unauthenticated", async () => {
    requireUserMock.mockResolvedValue(null);
    const { GET } = await import("@/app/api/quotes/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });
});
