// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { createQuote, updateQuote, getQuote, deleteQuote, UnknownServiceKeyError } from "@/lib/repos/quotes";
import { createLead, getLead } from "@/lib/repos/leads";
import { QUOTE_SERVICES } from "@/lib/quotes/catalog";
import { POST } from "@/app/api/quotes/route";

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "u1", email: "test@greyline.test", name: "Test User" } })),
}));

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

describe("createQuote", () => {
  it("allocates a Q-#### number and recomputes totals server-side", async () => {
    const company = uniq("Repo Quote Co");
    // A client-sent subtotal is not part of the write shape at all — the
    // server always derives totals from services + users below.
    const created = await createQuote({
      company,
      contact: "Jane",
      users: 10,
      durationMonths: 12,
      services: QUOTE_SERVICES,
    });

    expect(created.number).toMatch(/^Q-\d{4,}$/);
    expect(typeof created.subtotal).toBe("number");
    expect(typeof created.vat).toBe("number");
    expect(typeof created.total).toBe("number");
    // 3 default-on services (180+120+150) * 10 users = 4500; vat 675; total 5175.
    expect(created.subtotal).toBe(4500);
    expect(created.vat).toBe(675);
    expect(created.total).toBe(5175);
  });

  it("allocates sequential numbers across creates", async () => {
    const first = await createQuote({
      company: uniq("Repo Quote A"),
      contact: "Jane",
      users: 5,
      durationMonths: 1,
      services: QUOTE_SERVICES,
    });
    const second = await createQuote({
      company: uniq("Repo Quote B"),
      contact: "Jane",
      users: 5,
      durationMonths: 1,
      services: QUOTE_SERVICES,
    });

    const firstNum = parseInt(first.number.replace("Q-", ""), 10);
    const secondNum = parseInt(second.number.replace("Q-", ""), 10);
    expect(secondNum).toBeGreaterThan(firstNum);
  });

  it("flips the lead's status to quoted in the same transaction", async () => {
    const leadName = uniq("Repo Quote Lead");
    const lead = await createLead({ name: leadName, message: "hi", source: "website" });
    expect(lead.status).toBe("new");

    const created = await createQuote({
      company: uniq("Repo Quote Lead Co"),
      contact: leadName,
      users: 3,
      durationMonths: 6,
      services: QUOTE_SERVICES,
      leadId: lead.id,
    });

    const updatedLead = await getLead(lead.id);
    expect(updatedLead?.status).toBe("quoted");
    expect(created.leadId).toBe(lead.id);
  });

  it("services Json round-trips as an array of service records", async () => {
    const created = await createQuote({
      company: uniq("Repo Quote Services"),
      contact: "Jane",
      users: 2,
      durationMonths: 1,
      services: QUOTE_SERVICES,
    });

    expect(Array.isArray(created.services)).toBe(true);
    expect(created.services).toHaveLength(QUOTE_SERVICES.length);
    expect(created.services[0]).toMatchObject({ key: "helpdesk", ppu: 180, on: true });
  });
});

describe("updateQuote", () => {
  it("recomputes totals from the resubmitted services + users", async () => {
    const created = await createQuote({
      company: uniq("Repo Quote Update"),
      contact: "Jane",
      users: 10,
      durationMonths: 12,
      services: QUOTE_SERVICES,
    });
    expect(created.subtotal).toBe(4500);

    const allOn = QUOTE_SERVICES.map((s) => ({ ...s, on: true }));
    const updated = await updateQuote(created.id, {
      company: created.company,
      contact: created.contact,
      users: 10,
      durationMonths: 12,
      services: allOn,
    });

    // helpdesk 180 + monitor 120 + security 150 + software 90 + onsite 60 = 600 * 10 = 6000
    expect(updated?.subtotal).toBe(6000);
    expect(updated?.vat).toBe(900);
    expect(updated?.total).toBe(6900);

    const fetched = await getQuote(created.id);
    expect(fetched?.subtotal).toBe(6000);
  });

  it("returns null for an unknown id", async () => {
    const updated = await updateQuote("nonexistent-id", {
      company: "X",
      contact: "Y",
      users: 1,
      durationMonths: 1,
      services: QUOTE_SERVICES,
    });
    expect(updated).toBeNull();
  });
});

describe("deleteQuote", () => {
  it("removes the quote so it no longer resolves via getQuote", async () => {
    const created = await createQuote({
      company: uniq("Repo Quote Delete"),
      contact: "Jane",
      users: 4,
      durationMonths: 6,
      services: QUOTE_SERVICES,
    });

    const ok = await deleteQuote(created.id);
    expect(ok).toBe(true);

    const fetched = await getQuote(created.id);
    expect(fetched).toBeNull();
  });

  it("returns false for an unknown id", async () => {
    const ok = await deleteQuote("nonexistent-id");
    expect(ok).toBe(false);
  });
});

// Final-review FIX 2: the server must not trust client-supplied quote
// pricing/copy — only `on` (and the key) may come from the request; every
// name/scope/ppu is re-derived from QUOTE_SERVICES by key.
describe("quote pricing is server-derived, not client-trusted", () => {
  function tampered() {
    // A crafted request: real key, but attacker-controlled ppu and name.
    return QUOTE_SERVICES.map((s) => ({ ...s, ppu: s.key === "helpdesk" ? 1 : s.ppu, name: `${s.name} (HACKED)` }));
  }

  it("createQuote ignores a tampered ppu/name and stores + totals the catalog values", async () => {
    const created = await createQuote({
      company: uniq("Tampered Create Co"),
      contact: "Jane",
      users: 10,
      durationMonths: 12,
      services: tampered(),
    });

    const helpdesk = created.services.find((s) => s.key === "helpdesk");
    expect(helpdesk?.ppu).toBe(180);
    expect(helpdesk?.name).toBe("AI WhatsApp Helpdesk");
    // 3 default-on services (180+120+150) * 10 users = 4500 — unaffected by the tampered ppu=1.
    expect(created.subtotal).toBe(4500);
    expect(created.vat).toBe(675);
    expect(created.total).toBe(5175);

    const fetched = await getQuote(created.id);
    const fetchedHelpdesk = fetched?.services.find((s) => s.key === "helpdesk");
    expect(fetchedHelpdesk?.ppu).toBe(180);
    expect(fetchedHelpdesk?.name).toBe("AI WhatsApp Helpdesk");
  });

  it("updateQuote ignores a tampered ppu/name and stores + totals the catalog values", async () => {
    const created = await createQuote({
      company: uniq("Tampered Update Co"),
      contact: "Jane",
      users: 10,
      durationMonths: 12,
      services: QUOTE_SERVICES,
    });

    const updated = await updateQuote(created.id, {
      company: created.company,
      contact: created.contact,
      users: 10,
      durationMonths: 12,
      services: tampered(),
    });

    const helpdesk = updated?.services.find((s) => s.key === "helpdesk");
    expect(helpdesk?.ppu).toBe(180);
    expect(helpdesk?.name).toBe("AI WhatsApp Helpdesk");
    expect(updated?.subtotal).toBe(4500);
  });

  it("createQuote throws UnknownServiceKeyError for a key not in the catalog", async () => {
    await expect(
      createQuote({
        company: uniq("Unknown Key Co"),
        contact: "Jane",
        users: 5,
        durationMonths: 1,
        services: [{ key: "not-a-real-service", name: "Whatever", scope: "whatever", ppu: 1, on: true }],
      }),
    ).rejects.toBeInstanceOf(UnknownServiceKeyError);
  });

  it("POST /api/quotes 400s for an unknown service key", async () => {
    const res = await POST(
      new Request("http://test/api/quotes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          company: uniq("Unknown Key Route Co"),
          contact: "Jane",
          users: 5,
          durationMonths: 1,
          services: [{ key: "not-a-real-service", name: "Whatever", scope: "whatever", ppu: 1, on: true }],
        }),
      }),
    );
    expect(res.status).toBe(400);
  });
});
