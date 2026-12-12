import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";

describe("schema", () => {
  it("creates a lead with defaults and unique metaLeadgenId", async () => {
    const a = await prisma.lead.create({ data: { name: "T", message: "hi", source: "website", metaLeadgenId: `mlg-${Date.now()}` } });
    expect(a.status).toBe("new");
    await expect(
      prisma.lead.create({ data: { name: "T2", message: "hi", source: "meta", metaLeadgenId: a.metaLeadgenId! } })
    ).rejects.toThrow(); // P2002
  });
  it("Quote_number_seq allocates from 1001", async () => {
    const [{ nextval }] = await prisma.$queryRaw<{ nextval: bigint }[]>`SELECT nextval('"Quote_number_seq"')`;
    expect(Number(nextval)).toBeGreaterThanOrEqual(1001);
  });
});
