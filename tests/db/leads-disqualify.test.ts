// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { prisma } from "@/lib/db";
import { createLead } from "@/lib/repos/leads";
import { POST } from "@/app/api/leads/[id]/disqualify/route";

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "u1", email: "test@greyline.test", name: "Test User" } })),
}));

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function req(id: string) {
  return POST(new Request(`http://test/api/leads/${id}/disqualify`, { method: "POST" }), {
    params: Promise.resolve({ id }),
  });
}

describe("POST /api/leads/[id]/disqualify", () => {
  it("sets status to disqualified and logs activity", async () => {
    const name = uniq("Disqualify Lead");
    const created = await createLead({ name, message: "not a fit", source: "website" });

    const res = await req(created.id);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("disqualified");
    expect(body.id).toBe(created.id);

    const activity = await prisma.activityLog.findFirst({
      where: { refId: created.id, kind: "lead_disqualified" },
    });
    expect(activity).toMatchObject({
      kind: "lead_disqualified",
      refType: "lead",
      refId: created.id,
      actor: "test@greyline.test",
    });
  });

  it("404s for an unknown id", async () => {
    const res = await req(uniq("nonexistent-id"));
    expect(res.status).toBe(404);
  });
});
