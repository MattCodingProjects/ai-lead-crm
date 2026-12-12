// @vitest-environment node
import { describe, it, expect, beforeAll } from "vitest";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/passwords";
import { verifyCredentials } from "@/lib/auth/verify";

const EMAIL = "test-verify@greyline.test";

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await prisma.user.create({
    data: { email: EMAIL, name: "Verify Test", passwordHash: await hashPassword("pw-123") },
  });
});

describe("verifyCredentials", () => {
  it("returns the safe user shape on valid credentials", async () => {
    const u = await verifyCredentials(EMAIL, "pw-123");
    expect(u).toMatchObject({ email: EMAIL, name: "Verify Test" });
    expect((u as any).passwordHash).toBeUndefined();
  });

  it("is case/whitespace tolerant on email", async () => {
    expect(await verifyCredentials(`  ${EMAIL.toUpperCase()} `, "pw-123")).not.toBeNull();
  });

  it("rejects wrong password, unknown user, empty input", async () => {
    expect(await verifyCredentials(EMAIL, "nope")).toBeNull();
    expect(await verifyCredentials("ghost@greyline.test", "pw-123")).toBeNull();
    expect(await verifyCredentials("", "")).toBeNull();
  });

  it("rejects inactive users", async () => {
    await prisma.user.update({ where: { email: EMAIL }, data: { active: false } });
    expect(await verifyCredentials(EMAIL, "pw-123")).toBeNull();
    await prisma.user.update({ where: { email: EMAIL }, data: { active: true } });
  });
});
