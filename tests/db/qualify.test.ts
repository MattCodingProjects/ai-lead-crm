// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { prisma } from "@/lib/db";
import { createLead } from "@/lib/repos/leads";
import { POST } from "@/app/api/leads/[id]/qualify/route";

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "u1", email: "test@greyline.test", name: "Test User" } })),
}));

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function req(id: string) {
  return POST(new Request(`http://test/api/leads/${id}/qualify`, { method: "POST" }), {
    params: Promise.resolve({ id }),
  });
}

describe("POST /api/leads/[id]/qualify", () => {
  it("creates a client from the lead, sets status qualified + clientId, logs activity", async () => {
    const name = uniq("Priya Naidoo");
    const company = uniq("Naidoo & Co");
    const lead = await createLead({
      name,
      company,
      email: "priya@naidoo.example",
      phone: "+27 82 000 0000",
      teamSize: "12",
      message: "Interested in managed IT support.",
      source: "meta",
    });
    await prisma.lead.update({ where: { id: lead.id }, data: { score: 82 } });

    const res = await req(lead.id);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.clientId).toBeTruthy();

    const client = await prisma.client.findUnique({ where: { id: body.clientId } });
    expect(client).toMatchObject({
      name: company,
      contact: name,
      email: "priya@naidoo.example",
      phone: "+27 82 000 0000",
      users: 12,
      tier: "core",
      stage: "potential",
      sinceLabel: "Lead · 82 score",
      nextAction: "Scope call to book",
    });

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead?.status).toBe("qualified");
    expect(updatedLead?.clientId).toBe(body.clientId);

    const activity = await prisma.activityLog.findFirst({
      where: { refId: lead.id, kind: "lead_qualified" },
    });
    expect(activity).toMatchObject({
      kind: "lead_qualified",
      refType: "lead",
      refId: lead.id,
      actor: "test@greyline.test",
    });
  });

  it("falls back to the lead's name (no company) and omits the score segment (no score)", async () => {
    const name = uniq("Sam Okafor");
    const lead = await createLead({
      name,
      message: "Do you support remote monitoring?",
      source: "whatsapp",
    });

    const res = await req(lead.id);
    expect(res.status).toBe(200);
    const body = await res.json();

    const client = await prisma.client.findUnique({ where: { id: body.clientId } });
    expect(client).toMatchObject({
      name,
      contact: name,
      users: 1,
      sinceLabel: "Lead",
    });
  });

  it("is idempotent: a second call returns the same clientId without creating another client", async () => {
    const name = uniq("Idempotent Co");
    const lead = await createLead({ name, message: "hello", source: "website" });

    const first = await req(lead.id);
    const firstBody = await first.json();

    const countBefore = await prisma.client.count();

    const second = await req(lead.id);
    expect(second.status).toBe(200);
    const secondBody = await second.json();
    expect(secondBody.clientId).toBe(firstBody.clientId);

    const countAfter = await prisma.client.count();
    expect(countAfter).toBe(countBefore);
  });

  it("404s for an unknown id", async () => {
    const res = await req(uniq("nonexistent-id"));
    expect(res.status).toBe(404);
  });
});
