import { describe, expect, it, vi } from "vitest";
import { notifySafely, type RunAgentDeps } from "@/lib/agent/run";
import type { LeadNotificationInput } from "@/lib/email/notify";

const input = { lead: { id: "lead-1" } } as unknown as LeadNotificationInput;

function depsWith(notify: RunAgentDeps["notify"]): RunAgentDeps {
  return {
    llm: async () => "{}",
    send: async () => {},
    notify,
  };
}

describe("notifySafely", () => {
  it("swallows a rejecting notify so ingestion is never disturbed", async () => {
    const notify = vi.fn().mockRejectedValue(new Error("smtp exploded"));
    await expect(notifySafely(depsWith(notify), input)).resolves.toBeUndefined();
    expect(notify).toHaveBeenCalledOnce();
  });

  it("swallows a notify that throws synchronously", async () => {
    const notify = vi.fn(() => {
      throw new Error("boom");
    });
    await expect(notifySafely(depsWith(notify), input)).resolves.toBeUndefined();
  });

  it("passes the input straight through on the happy path", async () => {
    const notify = vi.fn().mockResolvedValue(undefined);
    await notifySafely(depsWith(notify), input);
    expect(notify).toHaveBeenCalledWith(input);
  });
});
