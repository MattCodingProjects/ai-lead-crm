// @vitest-environment node
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { createLead } from "@/lib/repos/leads";
import { createClient } from "@/lib/repos/clients";
import { globalSearch } from "@/lib/repos/search";
import { getNotifications } from "@/lib/repos/notifications";

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

describe("globalSearch", () => {
  it("finds leads, clients and quotes matching a shared token, case-insensitively", async () => {
    const token = uniq("Zycron"); // unlikely to collide with other rows
    const lead = await createLead({ name: `${token} Contact`, message: "hi", source: "website" });
    const client = await createClient({ name: `${token} Holdings`, contact: "Jo" });
    const quote = await prisma.quote.create({
      data: {
        number: `Q-${uniq("T")}`,
        company: `${token} Holdings`,
        contact: "Jo",
        users: 5,
        durationMonths: 12,
        services: [],
        subtotal: 100,
        vat: 15,
        total: 115,
        status: "draft",
      },
    });

    const results = await globalSearch(token.toLowerCase());

    expect(results.leads.map((l) => l.id)).toContain(lead.id);
    expect(results.clients.map((c) => c.id)).toContain(client.id);
    expect(results.quotes.map((q) => q.id)).toContain(quote.id);
    // Decimal total is converted to a plain number across the boundary.
    const hit = results.quotes.find((q) => q.id === quote.id)!;
    expect(typeof hit.total).toBe("number");
    expect(hit.total).toBe(115);
  });

  it("returns empty groups for a blank query", async () => {
    expect(await globalSearch("   ")).toEqual({ leads: [], clients: [], quotes: [] });
  });
});

describe("getNotifications", () => {
  it("counts a fresh new lead as an action item and surfaces it in the list", async () => {
    const before = await getNotifications();

    const name = uniq("Notify Lead");
    const lead = await createLead({ name, message: "hi", source: "website" }); // status defaults to "new"

    const after = await getNotifications();

    expect(after.actionCount).toBe(before.actionCount + 1);
    const item = after.items.find((i) => i.href === `/leads?lead=${lead.id}`);
    expect(item).toBeDefined();
    expect(item!.actionable).toBe(true);
    expect(item!.text).toContain(name);
  });
});
