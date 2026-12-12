import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { LeadsView } from "@/components/leads/leads-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const LEADS = [
  {
    id: "lead-1",
    name: "Priya Naidoo",
    company: "Naidoo & Co",
    email: "priya@naidoo.example",
    phone: "+27 82 000 0000",
    teamSize: "10-20",
    source: "meta",
    campaign: "Q3 lead gen",
    message: "Interested in managed IT support for our office.",
    score: 82,
    status: "reviewing",
    metaLeadgenId: null,
    clientId: null,
    createdAt: "2026-07-12T09:00:00.000Z",
    updatedAt: "2026-07-12T09:00:00.000Z",
    latestReply: {
      id: "reply-1",
      draftText: "Thanks for reaching out — happy to help with managed IT support.",
      finalText: null,
      confidence: 88,
      state: "drafted",
      channel: "meta",
    },
  },
  {
    id: "lead-2",
    name: "Sam Okafor",
    company: "Okafor Logistics",
    email: null,
    phone: "+27 83 111 2222",
    teamSize: null,
    source: "whatsapp",
    campaign: null,
    message: "Do you support remote monitoring for our fleet?",
    score: null,
    status: "new",
    metaLeadgenId: null,
    clientId: null,
    createdAt: "2026-07-11T09:00:00.000Z",
    updatedAt: "2026-07-11T09:00:00.000Z",
    latestReply: null,
  },
];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("LeadsView", () => {
  beforeEach(() => {
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST" && url.includes("/disqualify")) {
        return jsonResponse({ ...LEADS[0], status: "disqualified" });
      }
      if (url.endsWith("/api/leads")) {
        return jsonResponse(LEADS);
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;
  });

  it("renders a row for each lead", async () => {
    render(<LeadsView />);
    expect(await screen.findByText("Priya Naidoo")).toBeInTheDocument();
    expect(screen.getByText("Sam Okafor")).toBeInTheDocument();
  });

  it("narrows rows with the source filter", async () => {
    render(<LeadsView />);
    await screen.findByText("Priya Naidoo");

    fireEvent.click(screen.getByRole("button", { name: /WhatsApp/i }));

    expect(screen.queryByText("Priya Naidoo")).not.toBeInTheDocument();
    expect(screen.getByText("Sam Okafor")).toBeInTheDocument();
  });

  it("opens the drawer with the enquiry text on row click", async () => {
    render(<LeadsView />);
    await screen.findByText("Priya Naidoo");

    fireEvent.click(screen.getByText("Priya Naidoo"));

    const drawer = await screen.findByRole("complementary", { name: "Lead detail" });
    expect(within(drawer).getByText("Interested in managed IT support for our office.")).toBeInTheDocument();
  });

  it("hides the AI drafted reply panel when the lead has no reply yet", async () => {
    render(<LeadsView />);
    await screen.findByText("Sam Okafor");

    fireEvent.click(screen.getByText("Sam Okafor"));

    const drawer = await screen.findByRole("complementary", { name: "Lead detail" });
    expect(within(drawer).queryByText(/AI drafted reply/i)).not.toBeInTheDocument();
  });

  it("approving a reply whose lead is disqualified shows the distinct 409 toast", async () => {
    const awaitingLead = { ...LEADS[0], latestReply: { ...LEADS[0].latestReply!, state: "awaiting_approval" } };
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/api/leads")) return jsonResponse([awaitingLead, LEADS[1]]);
      if (url.endsWith("/api/replies/reply-1") && method === "PATCH") {
        return jsonResponse({ error: "lead_disqualified" }, 409);
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<LeadsView />);
    await screen.findByText("Priya Naidoo");
    fireEvent.click(screen.getByText("Priya Naidoo"));

    const drawer = await screen.findByRole("complementary", { name: "Lead detail" });
    fireEvent.click(within(drawer).getByRole("button", { name: /approve & send/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This lead was disqualified"));
  });

  it("approving an already-decided reply shows the generic 409 toast, not the disqualified one", async () => {
    const awaitingLead = { ...LEADS[0], latestReply: { ...LEADS[0].latestReply!, state: "awaiting_approval" } };
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/api/leads")) return jsonResponse([awaitingLead, LEADS[1]]);
      if (url.endsWith("/api/replies/reply-1") && method === "PATCH") {
        return jsonResponse({ error: "already_decided" }, 409);
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<LeadsView />);
    await screen.findByText("Priya Naidoo");
    fireEvent.click(screen.getByText("Priya Naidoo"));

    const drawer = await screen.findByRole("complementary", { name: "Lead detail" });
    fireEvent.click(within(drawer).getByRole("button", { name: /approve & send/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This reply was already handled"));
  });

  it("Delete asks for confirmation, then calls DELETE and closes the drawer", async () => {
    const calls: { url: string; method: string }[] = [];
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method });
      if (method === "DELETE" && url === "/api/leads/lead-1") return jsonResponse({ ok: true });
      if (url.endsWith("/api/leads")) return jsonResponse(LEADS);
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<LeadsView />);
    await screen.findByText("Priya Naidoo");
    fireEvent.click(screen.getByText("Priya Naidoo"));

    const drawer = await screen.findByRole("complementary", { name: "Lead detail" });
    // First click reveals an inline confirm — it does not delete yet.
    fireEvent.click(within(drawer).getByRole("button", { name: /delete lead/i }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);

    fireEvent.click(within(drawer).getByRole("button", { name: /^delete$/i }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith("/api/leads/lead-1", { method: "DELETE" });
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Lead deleted"));
    // Drawer closes on success.
    await waitFor(() =>
      expect(screen.queryByRole("complementary", { name: "Lead detail" })).not.toBeInTheDocument(),
    );
  });

  it("Disqualify calls the disqualify endpoint and refreshes", async () => {
    render(<LeadsView />);
    await screen.findByText("Priya Naidoo");
    fireEvent.click(screen.getByText("Priya Naidoo"));

    const drawer = await screen.findByRole("complementary", { name: "Lead detail" });
    fireEvent.click(within(drawer).getByRole("button", { name: /disqualify/i }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith("/api/leads/lead-1/disqualify", { method: "POST" });
    });
  });

  it("Replied outside CRM marks the reply via PATCH and shows the success toast", async () => {
    const awaitingLead = { ...LEADS[0], latestReply: { ...LEADS[0].latestReply!, state: "awaiting_approval" } };
    const calls: { url: string; method: string; body: unknown }[] = [];
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null });
      if (url.endsWith("/api/replies/reply-1") && method === "PATCH") {
        return jsonResponse({ id: "reply-1", state: "sent_externally" });
      }
      if (url.endsWith("/api/leads")) return jsonResponse([awaitingLead, LEADS[1]]);
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<LeadsView />);
    await screen.findByText("Priya Naidoo");
    fireEvent.click(screen.getByText("Priya Naidoo"));

    const drawer = await screen.findByRole("complementary", { name: "Lead detail" });
    fireEvent.click(within(drawer).getByRole("button", { name: /replied outside crm/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Marked as replied outside the CRM"));
    const patchCall = calls.find((c) => c.method === "PATCH");
    expect(patchCall?.body).toEqual({ action: "mark_sent_externally" });
  });

  it("shows the Google Ads chip and narrows with the Google filter", async () => {
    const googleLead = {
      ...LEADS[1],
      id: "lead-3",
      name: "Gugu Search",
      source: "google",
      campaign: "greyline-search-cape-town",
      latestReply: null,
    };
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/leads")) return jsonResponse([...LEADS, googleLead]);
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<LeadsView />);
    await screen.findByText("Gugu Search");
    expect(screen.getAllByText("Google Ads").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /Google/i }));

    expect(screen.getByText("Gugu Search")).toBeInTheDocument();
    expect(screen.queryByText("Priya Naidoo")).not.toBeInTheDocument();
  });
});
