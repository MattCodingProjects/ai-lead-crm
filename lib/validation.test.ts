import { describe, expect, it } from "vitest";
import { enquiryCreate, leadCreate, leadUpdate, clientCreate, clientUpdate } from "@/lib/validation";

const baseEnquiry = { name: "Nadia", message: "hello", source: "website" as const };
const baseLead = { name: "Nadia", message: "hello", source: "website" as const };
const baseClient = { name: "Harbourview", contact: "Nadia" };

describe("enquiryCreate email/phone", () => {
  it("accepts a valid email", () => {
    const parsed = enquiryCreate.safeParse({ ...baseEnquiry, email: "nadia@harbourview.example" });
    expect(parsed.success).toBe(true);
  });

  it("rejects a malformed email", () => {
    const parsed = enquiryCreate.safeParse({ ...baseEnquiry, email: "not-an-email" });
    expect(parsed.success).toBe(false);
  });

  it("allows a missing email (optional)", () => {
    const parsed = enquiryCreate.safeParse(baseEnquiry);
    expect(parsed.success).toBe(true);
  });

  it("accepts a valid phone", () => {
    const parsed = enquiryCreate.safeParse({ ...baseEnquiry, phone: "+27 82 771 0034" });
    expect(parsed.success).toBe(true);
  });

  it("rejects a garbage phone", () => {
    const parsed = enquiryCreate.safeParse({ ...baseEnquiry, phone: "abc!!!" });
    expect(parsed.success).toBe(false);
  });

  it("allows a missing phone (optional)", () => {
    const parsed = enquiryCreate.safeParse(baseEnquiry);
    expect(parsed.success).toBe(true);
  });
});

describe("leadCreate email/phone", () => {
  it("accepts a valid email and rejects a malformed one", () => {
    expect(leadCreate.safeParse({ ...baseLead, email: "nadia@harbourview.example" }).success).toBe(true);
    expect(leadCreate.safeParse({ ...baseLead, email: "not-an-email" }).success).toBe(false);
  });

  it("accepts a valid phone and rejects a garbage one", () => {
    expect(leadCreate.safeParse({ ...baseLead, phone: "+27827710034" }).success).toBe(true);
    expect(leadCreate.safeParse({ ...baseLead, phone: "abc!!!" }).success).toBe(false);
  });
});

describe("leadUpdate email/phone (nullable + optional preserved)", () => {
  it("still allows null to clear the field", () => {
    const parsed = leadUpdate.safeParse({ email: null, phone: null });
    expect(parsed.success).toBe(true);
  });

  it("still allows omitting the fields entirely", () => {
    expect(leadUpdate.safeParse({ name: "Renamed" }).success).toBe(true);
  });

  it("rejects a malformed email", () => {
    expect(leadUpdate.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  it("rejects a garbage phone", () => {
    expect(leadUpdate.safeParse({ phone: "abc!!!" }).success).toBe(false);
  });
});

describe("clientCreate / clientUpdate email/phone (nullable + optional preserved)", () => {
  it("accepts a valid email/phone", () => {
    const parsed = clientCreate.safeParse({ ...baseClient, email: "nadia@harbourview.example", phone: "+27827710034" });
    expect(parsed.success).toBe(true);
  });

  it("rejects a malformed email", () => {
    expect(clientCreate.safeParse({ ...baseClient, email: "not-an-email" }).success).toBe(false);
  });

  it("rejects a garbage phone", () => {
    expect(clientCreate.safeParse({ ...baseClient, phone: "abc!!!" }).success).toBe(false);
  });

  it("clientUpdate still allows null to clear the fields", () => {
    const parsed = clientUpdate.safeParse({ email: null, phone: null });
    expect(parsed.success).toBe(true);
  });

  it("clientUpdate rejects a malformed email", () => {
    expect(clientUpdate.safeParse({ email: "not-an-email" }).success).toBe(false);
  });
});
