import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { AgentView } from "@/components/agent/agent-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const SETTINGS = {
  id: "settings",
  thresholdPct: 85,
  channelWhatsapp: true,
  channelMeta: true,
  channelWebsite: true,
  channelEmail: true,
  channelGoogle: true,
  updatedAt: "2026-07-12T09:00:00.000Z",
};

const ITEMS = [
  {
    id: "reply-1",
    leadId: "lead-1",
    leadName: "Thandi Ngubane",
    company: "Ngubane & Partners",
    channel: "email",
    source: "meta",
    draftText: "Hi Thandi — for a legal practice POPIA isn't optional.",
    confidence: 70,
    state: "awaiting_approval",
    createdAt: "2026-07-12T09:00:00.000Z",
  },
  {
    id: "reply-2",
    leadId: "lead-2",
    leadName: "Nadia Fourie",
    company: "Harbourview Accounting",
    channel: "email",
    source: "meta",
    draftText: "Hi Nadia — thanks for reaching out.",
    confidence: 80,
    state: "auto_sent",
    createdAt: "2026-07-12T08:00:00.000Z",
  },
];

const QUEUE = {
  stats: { handledWeek: 1, avgConfidence: 82, awaiting: 1, medianResponseMin: 5 },
  items: ITEMS,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("AgentView", () => {
  beforeEach(() => {
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/agent/queue")) return jsonResponse(QUEUE);
      if (url.endsWith("/api/agent/settings") && method === "GET") return jsonResponse(SETTINGS);
      if (url.endsWith("/api/agent/settings") && method === "PUT") {
        const patch = JSON.parse(String(init?.body));
        return jsonResponse({ ...SETTINGS, ...patch });
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;
  });

  it("renders stat cards and a row per queue item", async () => {
    render(<AgentView />);
    expect(await screen.findByText("Thandi Ngubane")).toBeInTheDocument();
    expect(screen.getByText("Nadia Fourie")).toBeInTheDocument();
    expect(screen.getByText("Handled this week")).toBeInTheDocument();
  });

  it("shows Approve/Edit only on the awaiting item, not the already-sent one", async () => {
    render(<AgentView />);
    await screen.findByText("Thandi Ngubane");

    expect(screen.getAllByRole("button", { name: /^approve$/i })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /^edit$/i })).toHaveLength(1);
  });

  it("moving the threshold slider re-classes the awaiting item's displayed pill instantly", async () => {
    render(<AgentView />);
    await screen.findByText("Thandi Ngubane");

    // Thandi's reply is 70% confidence; default threshold 85 -> needs approval.
    expect(screen.getByText("Needs approval")).toBeInTheDocument();

    const slider = screen.getByLabelText("Auto-send threshold");
    fireEvent.change(slider, { target: { value: "60" } });

    expect(screen.queryByText("Needs approval")).not.toBeInTheDocument();
    expect(screen.getByText("Auto-send")).toBeInTheDocument();
  });

  it("the threshold card's queue count only reflects awaiting items, not already-sent ones below the current threshold", async () => {
    render(<AgentView />);
    await screen.findByText("Thandi Ngubane");

    // Default threshold is 85. Thandi is awaiting_approval at 70% (below
    // threshold -> still needs a human, counts). Nadia is already auto_sent
    // at 80% (also below threshold, but it's a settled outcome, not
    // something waiting on a human) -> must NOT count, even though her
    // confidence is under the current threshold too.
    expect(screen.getByTestId("threshold-copy").textContent).toContain("1 in the queue right now.");
  });

  it("approving a reply whose lead is disqualified shows the distinct 409 toast", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/agent/queue")) return jsonResponse(QUEUE);
      if (url.endsWith("/api/agent/settings") && method === "GET") return jsonResponse(SETTINGS);
      if (url.endsWith("/api/replies/reply-1") && method === "PATCH") {
        return jsonResponse({ error: "lead_disqualified" }, 409);
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<AgentView />);
    await screen.findByText("Thandi Ngubane");

    fireEvent.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This lead was disqualified"));
  });

  it("approving an already-decided reply shows the generic 409 toast, not the disqualified one", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/agent/queue")) return jsonResponse(QUEUE);
      if (url.endsWith("/api/agent/settings") && method === "GET") return jsonResponse(SETTINGS);
      if (url.endsWith("/api/replies/reply-1") && method === "PATCH") {
        return jsonResponse({ error: "already_decided" }, 409);
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<AgentView />);
    await screen.findByText("Thandi Ngubane");

    fireEvent.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This reply was already handled"));
  });

  it("clicking a channel toggle PUTs the new value", async () => {
    render(<AgentView />);
    await screen.findByText("Thandi Ngubane");

    fireEvent.click(screen.getByRole("button", { name: /whatsapp/i }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        "/api/agent/settings",
        expect.objectContaining({ method: "PUT", body: JSON.stringify({ channelWhatsapp: false }) }),
      );
    });
  });

  it("clicking the Google Ads toggle PUTs channelGoogle", async () => {
    render(<AgentView />);
    await screen.findByText("Thandi Ngubane");

    fireEvent.click(screen.getByRole("button", { name: /google ads/i }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        "/api/agent/settings",
        expect.objectContaining({ method: "PUT", body: JSON.stringify({ channelGoogle: false }) }),
      );
    });
  });

  it("Replied outside CRM on an awaiting item PATCHes mark_sent_externally and toasts", async () => {
    const calls: { url: string; method: string; body: unknown }[] = [];
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null });
      if (url.endsWith("/api/agent/queue")) return jsonResponse(QUEUE);
      if (url.endsWith("/api/agent/settings") && method === "GET") return jsonResponse(SETTINGS);
      if (url.endsWith("/api/replies/reply-1") && method === "PATCH") {
        return jsonResponse({ id: "reply-1", state: "sent_externally" });
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<AgentView />);
    await screen.findByText("Thandi Ngubane");

    fireEvent.click(screen.getByRole("button", { name: /replied outside crm/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Marked as replied outside the CRM"));
    const patchCall = calls.find((c) => c.method === "PATCH");
    expect(patchCall?.body).toEqual({ action: "mark_sent_externally" });
  });

  it("a sent_externally item shows the neutral pill and no action buttons", async () => {
    const externalItem = { ...ITEMS[0], id: "reply-3", leadId: "lead-3", leadName: "Ext Lead", state: "sent_externally" };
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/api/agent/queue")) return jsonResponse({ ...QUEUE, items: [externalItem] });
      if (url.endsWith("/api/agent/settings") && method === "GET") return jsonResponse(SETTINGS);
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<AgentView />);
    await screen.findByText("Ext Lead");

    expect(screen.getByText("Sent externally")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^approve$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /replied outside crm/i })).not.toBeInTheDocument();
  });
});
