// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { GET, PUT } from "@/app/api/settings/reply/route";

const requireUserMock = vi.fn();
vi.mock("@/lib/auth/guard", () => ({ requireUser: () => requireUserMock() }));

beforeEach(() => {
  requireUserMock.mockReset();
  requireUserMock.mockResolvedValue({ id: "u1", email: "test@greyline.test", name: "Test User" });
});

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function put(body: unknown) {
  return PUT(
    new Request("http://test/api/settings/reply", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("GET/PUT /api/settings/reply", () => {
  it("GET returns 401 when unauthenticated", async () => {
    requireUserMock.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("PUT returns 401 when unauthenticated", async () => {
    requireUserMock.mockResolvedValue(null);
    const res = await put({ signature: "x" });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("GET returns the reply-settings row", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe("reply-settings");
  });

  it("PUT signature persists and logs a reply_settings_updated activity", async () => {
    const signature = uniq("Signature");
    const res = await put({ signature });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.signature).toBe(signature);

    const stored = await prisma.replySettings.findUnique({ where: { id: "reply-settings" } });
    expect(stored?.signature).toBe(signature);

    const activity = await prisma.activityLog.findFirst({
      where: { kind: "reply_settings_updated", actor: "test@greyline.test" },
      orderBy: { createdAt: "desc" },
    });
    expect(activity).toBeTruthy();
  });

  it("PUT empty subject returns 400 and does not persist", async () => {
    const subject = uniq("Subject");
    await put({ subject });
    const res = await put({ subject: "" });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("validation");
    expect(Array.isArray(body.issues)).toBe(true);

    const stored = await prisma.replySettings.findUnique({ where: { id: "reply-settings" } });
    expect(stored?.subject).toBe(subject);
  });

  it("PUT an unknown serviceIntros key returns 400", async () => {
    const res = await put({ serviceIntros: { "not-a-real-service": "intro copy" } });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("validation");
  });

  it("PUT a valid serviceIntros key persists", async () => {
    const intro = uniq("Intro");
    const res = await put({ serviceIntros: { helpdesk: intro } });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.serviceIntros).toEqual({ helpdesk: intro });
  });
});
