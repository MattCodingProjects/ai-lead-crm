import { describe, it, expect, vi, beforeEach } from "vitest";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));

import { requireUser } from "@/lib/auth/guard";

beforeEach(() => authMock.mockReset());

describe("requireUser", () => {
  it("returns the user when authenticated", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", email: "a@x.co", name: "A" } });
    expect(await requireUser()).toEqual({ id: "u1", email: "a@x.co", name: "A" });
  });
  it("returns null when unauthenticated", async () => {
    authMock.mockResolvedValue(null);
    expect(await requireUser()).toBeNull();
  });
  it("returns null when the session has no user id", async () => {
    authMock.mockResolvedValue({ user: { email: "a@x.co", name: "A" } });
    expect(await requireUser()).toBeNull();
  });
});
