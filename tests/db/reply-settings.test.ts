// @vitest-environment node
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { getReplySettings, updateReplySettings } from "@/lib/agent/reply-settings";

function uniq(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

describe("reply settings lib", () => {
  it("getReplySettings seeds and returns the default signature, subject, guidance, and serviceIntros for a fresh row", async () => {
    await prisma.replySettings.deleteMany({ where: { id: "reply-settings" } });
    const settings = await getReplySettings();
    expect(settings.id).toBe("reply-settings");
    expect(settings.signature).toBe("Greyline Group · Managed IT, Cape Town · example.com");
    expect(settings.subject).toBe("Re: your enquiry — Greyline Group");
    expect(settings.agentGuidance).toBe("");
    expect(settings.serviceIntros).toEqual({});
  });

  it("updateReplySettings persists a new signature and a serviceIntros map", async () => {
    const signature = uniq("Signature");
    const serviceIntros: Record<string, string> = { networking: uniq("Intro") };

    const updated = await updateReplySettings({ signature, serviceIntros });
    expect(updated.signature).toBe(signature);
    expect(updated.serviceIntros).toEqual(serviceIntros);

    const reread = await getReplySettings();
    expect(reread.signature).toBe(signature);
    expect(reread.serviceIntros).toEqual(serviceIntros);
  });

  it("updateReplySettings updates one field without disturbing others", async () => {
    await updateReplySettings({ subject: uniq("Subject A"), agentGuidance: "keep this" });
    const subject = uniq("Subject B");
    const updated = await updateReplySettings({ subject });
    expect(updated.subject).toBe(subject);
    expect(updated.agentGuidance).toBe("keep this");
  });
});
