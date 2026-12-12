import { createHmac } from "crypto";
import { describe, it, expect, afterEach, vi } from "vitest";
import { verifyMetaSignature, mapMetaLead, type MetaLeadgen } from "@/lib/integrations/meta";

function sign(secret: string, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

describe("verifyMetaSignature", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts a valid signature", () => {
    vi.stubEnv("META_APP_SECRET", "test-secret");
    const body = JSON.stringify({ hello: "world" });
    expect(verifyMetaSignature(body, sign("test-secret", body))).toBe(true);
  });

  it("rejects a signature computed with the wrong secret", () => {
    vi.stubEnv("META_APP_SECRET", "test-secret");
    const body = JSON.stringify({ hello: "world" });
    expect(verifyMetaSignature(body, sign("wrong-secret", body))).toBe(false);
  });

  it("rejects a signature over a tampered body", () => {
    vi.stubEnv("META_APP_SECRET", "test-secret");
    const body = JSON.stringify({ hello: "world" });
    const sig = sign("test-secret", body);
    expect(verifyMetaSignature(JSON.stringify({ hello: "tampered" }), sig)).toBe(false);
  });

  it("fails closed on a missing header", () => {
    vi.stubEnv("META_APP_SECRET", "test-secret");
    expect(verifyMetaSignature("{}", null)).toBe(false);
  });

  it("fails closed on a missing secret", () => {
    vi.stubEnv("META_APP_SECRET", "");
    const body = "{}";
    expect(verifyMetaSignature(body, sign("anything", body))).toBe(false);
  });

  it("fails closed on a malformed header", () => {
    vi.stubEnv("META_APP_SECRET", "test-secret");
    expect(verifyMetaSignature("{}", "not-a-signature")).toBe(false);
    expect(verifyMetaSignature("{}", "sha1=deadbeef")).toBe(false);
  });
});

describe("mapMetaLead", () => {
  it("maps a full-fields leadgen payload", () => {
    const leadgen: MetaLeadgen = {
      id: "leadgen-1",
      created_time: "2026-07-13T10:00:00+0000",
      campaign_name: "Q3 IT Support Push",
      field_data: [
        { name: "full_name", values: ["Nadia Fourie"] },
        { name: "email", values: ["nadia@harbourview.example"] },
        { name: "phone_number", values: ["+27824451120"] },
        { name: "company_name", values: ["Harbourview Accounting"] },
        { name: "team_size", values: ["14"] },
      ],
    };
    const result = mapMetaLead(leadgen);
    expect(result).toMatchObject({
      name: "Nadia Fourie",
      email: "nadia@harbourview.example",
      phone: "+27824451120",
      company: "Harbourview Accounting",
      teamSize: "14",
      source: "meta",
      campaign: "Q3 IT Support Push",
      metaLeadgenId: "leadgen-1",
      message: "(no message — Meta instant form)",
    });
  });

  it("maps minimal fields (name + email only), leaving the rest null", () => {
    const leadgen: MetaLeadgen = {
      id: "leadgen-2",
      field_data: [
        { name: "name", values: ["Pieter van Wyk"] },
        { name: "email", values: ["pieter@atlanticyachts.example"] },
      ],
    };
    const result = mapMetaLead(leadgen);
    expect(result.name).toBe("Pieter van Wyk");
    expect(result.email).toBe("pieter@atlanticyachts.example");
    expect(result.phone).toBeNull();
    expect(result.company).toBeNull();
    expect(result.teamSize).toBeNull();
    expect(result.campaign).toBeNull();
    expect(result.message).toBe("(no message — Meta instant form)");
  });

  it("assembles custom-question field_data into the message as Question: Answer lines", () => {
    const leadgen: MetaLeadgen = {
      id: "leadgen-3",
      field_data: [
        { name: "full_name", values: ["Thandi Ngubane"] },
        { name: "budget_range", values: ["$5k-$10k/mo"] },
        { name: "how_did_you_hear_about_us", values: ["Facebook ad"] },
      ],
    };
    const result = mapMetaLead(leadgen);
    expect(result.message).toBe("Budget Range: $5k-$10k/mo\nHow Did You Hear About Us: Facebook ad");
  });

  it("uppercases domain acronyms in humanized question labels", () => {
    const leadgen: MetaLeadgen = {
      id: "leadgen-6",
      field_data: [
        { name: "full_name", values: ["Sipho Dlamini"] },
        { name: "who_looks_after_your_it", values: ["An outside IT company"] },
      ],
    };
    const result = mapMetaLead(leadgen);
    expect(result.message).toBe("Who Looks After Your IT: An outside IT company");
  });

  it("falls back to a deterministic placeholder name when no name field is present", () => {
    const leadgen: MetaLeadgen = {
      id: "leadgen-4",
      field_data: [{ name: "budget_range", values: ["$1k-$5k/mo"] }],
    };
    const result = mapMetaLead(leadgen);
    expect(result.name).toBe("Meta lead leadgen-4");
  });

  it("joins multiple values for a single field with a comma", () => {
    const leadgen: MetaLeadgen = {
      id: "leadgen-5",
      field_data: [
        { name: "full_name", values: ["Johan Kriel"] },
        { name: "services_interested_in", values: ["Managed IT", "Security"] },
      ],
    };
    const result = mapMetaLead(leadgen);
    expect(result.message).toBe("Services Interested In: Managed IT, Security");
  });
});
