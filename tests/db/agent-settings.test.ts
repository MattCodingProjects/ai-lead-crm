// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { prisma } from "@/lib/db";
import { GET, PUT } from "@/app/api/agent/settings/route";

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "u1", email: "test@greyline.test", name: "Test User" } })),
}));

function get() {
  return GET();
}

function put(body: unknown) {
  return PUT(
    new Request("http://test/api/agent/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("GET/PUT /api/agent/settings", () => {
  it("GET creates-and-returns defaults on first read", async () => {
    // The singleton is shared across the suite; assert shape/defaults rather
    // than assuming this is literally the first-ever read.
    const res = await get();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe("settings");
    expect(typeof body.thresholdPct).toBe("number");
    expect(typeof body.channelWhatsapp).toBe("boolean");
    expect(typeof body.channelMeta).toBe("boolean");
    expect(typeof body.channelWebsite).toBe("boolean");
    expect(typeof body.channelEmail).toBe("boolean");
  });

  it("GET returns schema defaults (85, all five channels true) for a fresh row", async () => {
    await prisma.agentSettings.deleteMany({ where: { id: "settings" } });
    const res = await get();
    const body = await res.json();
    expect(body).toMatchObject({
      thresholdPct: 85,
      channelWhatsapp: true,
      channelMeta: true,
      channelWebsite: true,
      channelEmail: true,
      channelGoogle: true,
    });
  });

  it("PUT threshold 90 persists", async () => {
    const res = await put({ thresholdPct: 90 });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.thresholdPct).toBe(90);

    const stored = await prisma.agentSettings.findUnique({ where: { id: "settings" } });
    expect(stored?.thresholdPct).toBe(90);
  });

  it("PUT a channel toggle persists without disturbing the threshold", async () => {
    await put({ thresholdPct: 77 });
    const res = await put({ channelWhatsapp: false });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.channelWhatsapp).toBe(false);
    expect(body.thresholdPct).toBe(77);
  });

  it("PUT 45 (below range) returns 400 and does not persist", async () => {
    await put({ thresholdPct: 60 });
    const res = await put({ thresholdPct: 45 });
    expect(res.status).toBe(400);

    const stored = await prisma.agentSettings.findUnique({ where: { id: "settings" } });
    expect(stored?.thresholdPct).toBe(60);
  });

  it("PUT 100 (above range) returns 400", async () => {
    const res = await put({ thresholdPct: 100 });
    expect(res.status).toBe(400);
  });

  it("PUT channelGoogle round-trips", async () => {
    const res = await put({ channelGoogle: false });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.channelGoogle).toBe(false);

    const restored = await put({ channelGoogle: true });
    expect((await restored.json()).channelGoogle).toBe(true);
  });
});
