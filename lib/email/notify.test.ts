import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isNotifyConfigured,
  renderNotificationSubject,
  renderNotificationText,
  sendLeadNotification,
  type LeadNotificationInput,
} from "@/lib/email/notify";

// Hoisted so the mock factory below (which vitest hoists above the imports)
// can reference these without a "cannot access before initialization" error.
const { sendMailMock, createTransportMock } = vi.hoisted(() => {
  return {
    sendMailMock: vi.fn().mockResolvedValue({ messageId: "test-message-id" }),
    createTransportMock: vi.fn(),
  };
});

vi.mock("nodemailer", () => ({
  default: {
    createTransport: createTransportMock,
  },
}));

const base: LeadNotificationInput = {
  lead: {
    id: "lead-1",
    name: "Felix Chizeya",
    company: null,
    email: "felix@example.com",
    phone: "+27820000001",
    teamSize: "50_plus",
    source: "meta",
    campaign: "Greyline — Lead gen — Cape Town SMB — proving",
    message: "What Do You Need Help With: day_to_day_support\nWho Looks After Your IT: myself",
  },
  score: 85,
  confidence: 92,
  outcome: "awaiting_approval",
};

describe("renderNotificationSubject", () => {
  it("names the lead and the source", () => {
    expect(renderNotificationSubject(base)).toBe("New lead — Felix Chizeya (meta)");
  });
});

describe("renderNotificationText", () => {
  it("includes the contact details, campaign and score", () => {
    const text = renderNotificationText(base);
    expect(text).toContain("Felix Chizeya");
    expect(text).toContain("felix@example.com");
    expect(text).toContain("+27820000001");
    expect(text).toContain("50_plus");
    expect(text).toContain("Greyline — Lead gen — Cape Town SMB — proving");
    expect(text).toContain("85");
  });

  it("includes the lead's message lines verbatim", () => {
    const text = renderNotificationText(base);
    expect(text).toContain("What Do You Need Help With: day_to_day_support");
    expect(text).toContain("Who Looks After Your IT: myself");
  });

  it("renders a missing company as (not provided) rather than null", () => {
    const text = renderNotificationText(base);
    expect(text).toContain("(not provided)");
    expect(text).not.toContain("null");
  });

  it("states that the draft awaits approval", () => {
    expect(renderNotificationText(base)).toContain("awaiting approval");
  });

  it("states when the agent is auto-sending instead", () => {
    const text = renderNotificationText({ ...base, outcome: "auto_sending" });
    expect(text).toContain("auto-sending");
    expect(text).not.toContain("awaiting approval");
  });

  it("flags an agent failure and omits a score it does not have", () => {
    const text = renderNotificationText({
      ...base,
      score: null,
      confidence: null,
      outcome: "agent_failed",
    });
    expect(text).toContain("manual attention");
    expect(text).not.toContain("null");
  });
});

describe("isNotifyConfigured", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is false when NOTIFY_SMTP_PASS is empty", () => {
    vi.stubEnv("NOTIFY_SMTP_PASS", "");
    expect(isNotifyConfigured()).toBe(false);
  });

  it("is false when NOTIFY_SMTP_PASS is missing entirely", () => {
    vi.stubEnv("NOTIFY_SMTP_PASS", undefined as unknown as string);
    expect(isNotifyConfigured()).toBe(false);
  });

  it("is true once a password is present", () => {
    vi.stubEnv("NOTIFY_SMTP_PASS", "app-password");
    expect(isNotifyConfigured()).toBe(true);
  });
});

describe("sendLeadNotification", () => {
  beforeEach(() => {
    createTransportMock.mockReturnValue({ sendMail: sendMailMock });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    sendMailMock.mockClear();
    createTransportMock.mockClear();
  });

  it("resolves without throwing when notifications are unconfigured", async () => {
    vi.stubEnv("NOTIFY_SMTP_PASS", "");
    await expect(sendLeadNotification(base)).resolves.toBeUndefined();
  });

  it("never calls sendMail when notifications are unconfigured", async () => {
    vi.stubEnv("NOTIFY_SMTP_PASS", "");
    await sendLeadNotification(base);
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it("calls sendMail exactly once with from/to/subject/text wired correctly when configured", async () => {
    // getNotifyTransport() caches a module-level singleton the first time it's
    // constructed, so a fresh module instance is needed to guarantee this test
    // observes the env it just stubbed rather than a transport built earlier.
    vi.resetModules();
    vi.stubEnv("NOTIFY_SMTP_PASS", "test-app-password");
    vi.stubEnv("NOTIFY_FROM", "Greyline CRM <ops@example.com>");
    vi.stubEnv("NOTIFY_TO", "admin@example.com");

    const notify = await import("@/lib/email/notify");
    await notify.sendLeadNotification(base);

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const mailOptions = sendMailMock.mock.calls[0][0];
    expect(mailOptions.from).toBe("Greyline CRM <ops@example.com>");
    expect(mailOptions.to).toBe("admin@example.com");
    expect(mailOptions.subject).toBe(renderNotificationSubject(base));
    expect(mailOptions.text).toBe(renderNotificationText(base));
  });

  it("sends from the configured NOTIFY_FROM address and to the configured NOTIFY_TO address — not swapped", async () => {
    vi.resetModules();
    vi.stubEnv("NOTIFY_SMTP_PASS", "test-app-password");
    // Deliberately distinct, asymmetric fake addresses: if the implementation
    // ever swapped `from` and `to`, these exact-equality assertions fail.
    vi.stubEnv("NOTIFY_FROM", "notify-from@example.test");
    vi.stubEnv("NOTIFY_TO", "notify-to@example.test");

    const notify = await import("@/lib/email/notify");
    await notify.sendLeadNotification(base);

    const mailOptions = sendMailMock.mock.calls[0][0];
    expect(mailOptions.from).toBe("notify-from@example.test");
    expect(mailOptions.to).toBe("notify-to@example.test");
    expect(mailOptions.from).not.toBe("notify-to@example.test");
    expect(mailOptions.to).not.toBe("notify-from@example.test");
  });
});
