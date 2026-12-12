// @vitest-environment node
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { listLeads, getLead, createLead, updateLead, deleteLead } from "@/lib/repos/leads";
import { listClients, getClient, createClient, updateClient, deleteClient } from "@/lib/repos/clients";
import { logActivity } from "@/lib/activity";
import { clientUpdate } from "@/lib/validation";

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

describe("leads repo", () => {
  it("creates a lead with defaults and lists it with latestReply: null", async () => {
    const name = uniq("Repo Lead");
    const created = await createLead({ name, message: "hi there", source: "website" });
    expect(created.status).toBe("new");
    expect(created.score).toBeNull();

    const rows = await listLeads({ search: name });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: created.id, name, latestReply: null });

    const fetched = await getLead(created.id);
    expect(fetched).toMatchObject({ id: created.id, latestReply: null });
  });

  it("listLeads({ source }) filters by source", async () => {
    const metaName = uniq("Repo Meta Lead");
    const webName = uniq("Repo Web Lead");
    await createLead({ name: metaName, message: "hi", source: "meta" });
    await createLead({ name: webName, message: "hi", source: "website" });

    const metaRows = await listLeads({ source: "meta", search: metaName });
    expect(metaRows).toHaveLength(1);
    expect(metaRows[0].source).toBe("meta");

    const webRows = await listLeads({ source: "meta", search: webName });
    expect(webRows).toHaveLength(0);
  });

  it("updateLead patches status via repo", async () => {
    const name = uniq("Repo Status Lead");
    const created = await createLead({ name, message: "hi", source: "referral" });
    const updated = await updateLead(created.id, { status: "qualified" });
    expect(updated?.status).toBe("qualified");
  });

  it("deleteLead removes the row; unknown id returns null/false", async () => {
    const name = uniq("Repo Delete Lead");
    const created = await createLead({ name, message: "hi", source: "website" });
    expect(await deleteLead(created.id)).toBe(true);
    expect(await getLead(created.id)).toBeNull();
    expect(await deleteLead("nonexistent-id")).toBe(false);
    expect(await updateLead("nonexistent-id", { status: "qualified" })).toBeNull();
  });
});

describe("clients repo", () => {
  it("create -> list by stage -> mrr round-trips as number", async () => {
    const name = uniq("Repo Client");
    const created = await createClient({ name, contact: "Jane", stage: "current", mrr: 1234.56 });
    expect(typeof created.mrr).toBe("number");
    expect(created.mrr).toBe(1234.56);

    const rows = await listClients({ stage: "current" });
    const found = rows.find((r) => r.id === created.id);
    expect(found).toBeDefined();
    expect(typeof found!.mrr).toBe("number");
    expect(found!.mrr).toBe(1234.56);

    const otherStage = await listClients({ stage: "future" });
    expect(otherStage.find((r) => r.id === created.id)).toBeUndefined();
  });

  it("updateClient patches and returns mrr as number", async () => {
    const name = uniq("Repo Client Update");
    const created = await createClient({ name, contact: "Jane", mrr: 100 });
    const updated = await updateClient(created.id, { mrr: 250.5 });
    expect(updated?.mrr).toBe(250.5);
  });

  it("deleteClient removes the row; unknown id returns false", async () => {
    const name = uniq("Repo Client Delete");
    const created = await createClient({ name, contact: "Jane" });
    expect(await deleteClient(created.id)).toBe(true);
    expect(await deleteClient("nonexistent-id")).toBe(false);
  });

  it("clientUpdate accepts null to clear nullable fields, and it persists", async () => {
    const name = uniq("Repo Client Clear");
    const created = await createClient({
      name,
      contact: "Jane",
      email: "jane@example.com",
      nextAction: "follow up",
    });

    const parsed = clientUpdate.safeParse({ email: null, nextAction: null });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const updated = await updateClient(created.id, parsed.data);
    expect(updated?.email).toBeNull();
    expect(updated?.nextAction).toBeNull();

    const fetched = await getClient(created.id);
    expect(fetched?.email).toBeNull();
    expect(fetched?.nextAction).toBeNull();
  });
});

describe("logActivity", () => {
  it("writes a row", async () => {
    const summary = uniq("activity summary");
    await logActivity({ kind: "lead_created", summary, actor: "test@greyline.test" });
    const row = await prisma.activityLog.findFirst({ where: { summary } });
    expect(row).toMatchObject({ kind: "lead_created", summary, actor: "test@greyline.test" });
  });

  it("never throws even if the write fails", async () => {
    await expect(
      logActivity({ kind: "lead_created", summary: "x", actor: "test@greyline.test", refId: "x".repeat(10000) })
    ).resolves.toBeUndefined();
  });
});
