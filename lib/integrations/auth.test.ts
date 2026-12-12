import { describe, it, expect } from "vitest";
import { hashToken } from "@/lib/integrations/auth";

describe("hashToken", () => {
  it("is deterministic and 64 hex chars (sha256)", () => {
    const a = hashToken("secret-abc");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken("secret-abc")).toBe(a);
    expect(hashToken("other")).not.toBe(a);
  });
});
