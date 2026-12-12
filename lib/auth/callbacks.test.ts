import { describe, it, expect, vi } from "vitest";
import { makeJwtCallback, sessionCallback, JWT_RECHECK_MS } from "@/lib/auth/callbacks";

const active = async () => ({ active: true });

describe("makeJwtCallback", () => {
  it("copies id from user on sign-in and stamps checkedAt", async () => {
    const jwt = makeJwtCallback(active);
    const token = await jwt({ token: {}, user: { id: "u1" } as any });
    expect(token).toMatchObject({ id: "u1", invalid: false });
    expect(typeof (token as any).checkedAt).toBe("number");
  });

  it("skips the db re-check while within the recheck window", async () => {
    const check = vi.fn(active);
    const jwt = makeJwtCallback(check);
    const fresh = { id: "u1", checkedAt: Date.now(), invalid: false };
    const token = await jwt({ token: fresh as any, user: undefined as any });
    expect(check).not.toHaveBeenCalled();
    expect(token).toMatchObject({ id: "u1", invalid: false });
  });

  it("marks the token invalid when the user is no longer active", async () => {
    const check = vi.fn(async () => ({ active: false }));
    const jwt = makeJwtCallback(check);
    const stale = { id: "u1", checkedAt: Date.now() - JWT_RECHECK_MS - 1, invalid: false };
    const token = await jwt({ token: stale as any, user: undefined as any });
    expect(check).toHaveBeenCalledWith("u1");
    expect((token as any).invalid).toBe(true);
  });
});

describe("sessionCallback", () => {
  it("projects id onto session.user for a valid token", () => {
    const s = sessionCallback({ session: { user: { email: "a@b.co" } } as any, token: { id: "u1" } as any });
    expect(s.user).toMatchObject({ id: "u1" });
  });
  it("strips user.id when the token is invalid so requireUser rejects", () => {
    const s = sessionCallback({ session: { user: { email: "a@b.co" } } as any, token: { id: "u1", invalid: true } as any });
    expect(s.user?.id).toBeUndefined();
  });
});
