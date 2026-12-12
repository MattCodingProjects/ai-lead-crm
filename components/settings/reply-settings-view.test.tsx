import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { ReplySettingsView } from "@/components/settings/reply-settings-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const SETTINGS = {
  id: "reply-settings",
  signature: "Greyline Group · Managed IT, Cape Town · example.com",
  subject: "Re: your enquiry — Greyline Group",
  agentGuidance: "Keep replies under 120 words.",
  serviceIntros: {
    helpdesk: "Our AI helpdesk covers first-line support around the clock.",
    monitor: "",
    security: "",
    software: "",
    onsite: "",
  },
  updatedAt: "2026-07-12T09:00:00.000Z",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("ReplySettingsView", () => {
  beforeEach(() => {
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/settings/reply") && method === "GET") return jsonResponse(SETTINGS);
      if (url.endsWith("/api/settings/reply") && method === "PUT") {
        const patch = JSON.parse(String(init?.body));
        return jsonResponse({ ...SETTINGS, ...patch, updatedAt: "2026-07-13T09:00:00.000Z" });
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;
  });

  it("renders current values from the loaded settings", async () => {
    render(<ReplySettingsView />);

    expect(await screen.findByDisplayValue(SETTINGS.signature)).toBeInTheDocument();
    expect(screen.getByDisplayValue(SETTINGS.subject)).toBeInTheDocument();
    expect(screen.getByDisplayValue(SETTINGS.agentGuidance)).toBeInTheDocument();
    expect(screen.getByDisplayValue(SETTINGS.serviceIntros.helpdesk)).toBeInTheDocument();
    expect(screen.getByText("AI WhatsApp Helpdesk")).toBeInTheDocument();
  });

  it("editing the signature and saving PUTs the new value with serviceIntros as a map", async () => {
    render(<ReplySettingsView />);
    await screen.findByDisplayValue(SETTINGS.signature);

    const signatureField = screen.getByLabelText("Signature");
    fireEvent.change(signatureField, { target: { value: "New signature block" } });

    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        "/api/settings/reply",
        expect.objectContaining({ method: "PUT" }),
      );
    });

    const putCall = (fetch as ReturnType<typeof vi.fn>).mock.calls.find(
      (call: unknown[]) => (call[1] as RequestInit | undefined)?.method === "PUT",
    );
    const body = JSON.parse(String((putCall?.[1] as RequestInit | undefined)?.body));
    expect(body.signature).toBe("New signature block");
    expect(body.serviceIntros).toEqual(SETTINGS.serviceIntros);

    await waitFor(() => expect(screen.getByRole("button", { name: /save changes/i })).not.toBeDisabled());
    expect(toast.success).toHaveBeenCalledWith("Settings saved");
  });

  it("shows an error toast and stops disabling Save when the PUT fails", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/api/settings/reply") && method === "GET") return jsonResponse(SETTINGS);
      if (url.endsWith("/api/settings/reply") && method === "PUT") return jsonResponse({ error: "boom" }, 500);
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<ReplySettingsView />);
    await screen.findByDisplayValue(SETTINGS.signature);

    const saveButton = screen.getByRole("button", { name: /save changes/i });
    fireEvent.click(saveButton);

    await waitFor(() => expect(saveButton).not.toBeDisabled());
    expect(toast.error).toHaveBeenCalledWith("Could not save settings");
  });

  it("clearing the subject disables Save and blocks the PUT (subject is required by the API)", async () => {
    render(<ReplySettingsView />);
    await screen.findByDisplayValue(SETTINGS.signature);

    const subjectField = screen.getByLabelText("Email subject");
    fireEvent.change(subjectField, { target: { value: "" } });

    const saveButton = screen.getByRole("button", { name: /save changes/i });
    expect(saveButton).toBeDisabled();
    expect(screen.getByText(/subject can.t be empty/i)).toBeInTheDocument();

    fireEvent.click(saveButton);
    expect(fetch).not.toHaveBeenCalledWith("/api/settings/reply", expect.objectContaining({ method: "PUT" }));
  });

  it("surfaces the specific field on a validation error instead of a generic message", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/api/settings/reply") && method === "GET") return jsonResponse(SETTINGS);
      if (url.endsWith("/api/settings/reply") && method === "PUT") {
        return jsonResponse(
          {
            error: "validation",
            issues: [{ path: ["subject"], message: "Too small: expected string to have >=1 characters" }],
          },
          400,
        );
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<ReplySettingsView />);
    await screen.findByDisplayValue(SETTINGS.signature);

    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("subject"));
    });
    expect(toast.error).not.toHaveBeenCalledWith("Could not save settings");
  });
});
