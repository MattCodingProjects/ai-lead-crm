import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/passwords";

describe("passwords", () => {
  it("hashes with bcrypt (12 rounds) and never stores plaintext", async () => {
    const hash = await hashPassword("s3cret!");
    expect(hash).not.toContain("s3cret!");
    expect(hash.startsWith("$2")).toBe(true);
    expect(hash).toMatch(/\$12\$/);
  });

  it("verifies a correct password and rejects a wrong one", async () => {
    const hash = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });
});
