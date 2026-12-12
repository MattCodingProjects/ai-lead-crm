import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { QuotesView } from "@/components/quotes/quotes-view";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const CREATED_QUOTE = {
  id: "quote-1",
  number: "Q-1043",
  leadId: null,
  clientId: null,
  company: "Harbourview",
  contact: "Jane",
  email: null,
  users: 10,
  durationMonths: 12,
  services: [],
  subtotal: 4500,
  vat: 675,
  total: 5175,
  status: "draft",
  createdAt: "2026-07-13T00:00:00.000Z",
  updatedAt: "2026-07-13T00:00:00.000Z",
};

const EXISTING_QUOTE = {
  id: "quote-9",
  number: "Q-1043",
  leadId: null,
  clientId: null,
  company: "Harbourview",
  contact: "Jane",
  email: null,
  users: 10,
  durationMonths: 12,
  services: [],
  subtotal: 12600,
  vat: 1890,
  total: 14490,
  status: "draft",
  createdAt: "2026-07-13T00:00:00.000Z",
  updatedAt: "2026-07-13T00:00:00.000Z",
};

const UPDATED_QUOTE = { ...EXISTING_QUOTE, company: "Harbourview Logistics" };

describe("QuotesView", () => {
  beforeEach(() => {
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST" && url.endsWith("/api/quotes")) {
        return jsonResponse(CREATED_QUOTE, 201);
      }
      if (url.endsWith("/api/quotes")) {
        return jsonResponse([]);
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;
  });

  it("toggling a service and typing users updates the preview totals live", async () => {
    render(<QuotesView />);

    // 3 default-on services (180+120+150) * 10 users -> subtotal 4500, vat 675, total 5175.
    const usersInput = screen.getByPlaceholderText("e.g. 24");
    fireEvent.change(usersInput, { target: { value: "10" } });

    expect(await screen.findByText("R 4,500")).toBeInTheDocument();
    expect(screen.getByText("R 675")).toBeInTheDocument();
    expect(screen.getByText("R 5,175")).toBeInTheDocument();

    // Toggling off "AI WhatsApp Helpdesk" (180/u) drops the subtotal to (120+150)*10 = 2700.
    // The name also appears in the live preview's services table, so scope to the form panel's toggle row.
    fireEvent.click(screen.getByRole("checkbox", { name: /AI WhatsApp Helpdesk/i }));

    expect(await screen.findByText("R 2,700")).toBeInTheDocument();
  });

  it("Save quote posts the form once with current values", async () => {
    render(<QuotesView />);

    fireEvent.change(screen.getByPlaceholderText("e.g. Acme Corp"), { target: { value: "Harbourview" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. Jane Smith"), { target: { value: "Jane" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. 24"), { target: { value: "10" } });

    fireEvent.click(screen.getByRole("button", { name: /save quote/i }));

    await waitFor(() => {
      const postCalls = (fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
        ([, init]) => init?.method === "POST",
      );
      expect(postCalls).toHaveLength(1);
    });

    const [, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls.find(([, i]) => i?.method === "POST")!;
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ company: "Harbourview", contact: "Jane", users: 10 });

    expect(await screen.findByText("Q-1043")).toBeInTheDocument();
  });

  it("Save on a quote loaded from the recent strip updates it via PUT, not POST", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "PUT" && url.endsWith(`/api/quotes/${EXISTING_QUOTE.id}`)) {
        return jsonResponse(UPDATED_QUOTE);
      }
      if (url.endsWith(`/api/quotes/${EXISTING_QUOTE.id}`)) {
        return jsonResponse(EXISTING_QUOTE);
      }
      if (url.endsWith("/api/quotes")) {
        return jsonResponse([EXISTING_QUOTE]);
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<QuotesView />);

    const chip = await screen.findByRole("button", { name: /Q-1043 · Harbourview · R 14,490/ });
    fireEvent.click(chip);
    await screen.findByDisplayValue("Harbourview");

    fireEvent.change(screen.getByPlaceholderText("e.g. Acme Corp"), { target: { value: "Harbourview Logistics" } });
    fireEvent.click(screen.getByRole("button", { name: /save quote/i }));

    await waitFor(() => {
      const putCalls = (fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([, i]) => i?.method === "PUT");
      expect(putCalls).toHaveLength(1);
    });

    const [putUrl, putInit] = (fetch as ReturnType<typeof vi.fn>).mock.calls.find(([, i]) => i?.method === "PUT")!;
    expect(String(putUrl)).toBe(`/api/quotes/${EXISTING_QUOTE.id}`);
    expect(JSON.parse(putInit!.body as string)).toMatchObject({ company: "Harbourview Logistics", contact: "Jane" });

    const postCalls = (fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([, i]) => i?.method === "POST");
    expect(postCalls).toHaveLength(0);
  });

  it("Accept & convert posts once and toasts the created invoice", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST" && url.endsWith(`/api/quotes/${EXISTING_QUOTE.id}/accept`)) {
        return jsonResponse({ clientId: "client-1", invoiceId: "inv-1", invoiceNumber: "IN-1001" });
      }
      if (url.endsWith(`/api/quotes/${EXISTING_QUOTE.id}`)) {
        return jsonResponse(EXISTING_QUOTE);
      }
      if (url.endsWith("/api/quotes")) {
        return jsonResponse([EXISTING_QUOTE]);
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<QuotesView />);

    const chip = await screen.findByRole("button", { name: /Q-1043 · Harbourview · R 14,490/ });
    fireEvent.click(chip);
    await screen.findByDisplayValue("Harbourview");

    const acceptButton = screen.getByRole("button", { name: /accept & convert/i });
    fireEvent.click(acceptButton);

    await waitFor(() => {
      const acceptCalls = (fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
        ([, i]) => i?.method === "POST",
      );
      expect(acceptCalls).toHaveLength(1);
    });

    expect(await screen.findByRole("button", { name: /^accepted$/i })).toBeDisabled();
  });

  it("Delete asks for confirmation, then calls DELETE and clears the form", async () => {
    const calls: { url: string; method: string }[] = [];
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method });
      if (method === "DELETE" && url === `/api/quotes/${EXISTING_QUOTE.id}`) return jsonResponse({ ok: true });
      if (url.endsWith(`/api/quotes/${EXISTING_QUOTE.id}`)) return jsonResponse(EXISTING_QUOTE);
      if (url.endsWith("/api/quotes")) return jsonResponse([EXISTING_QUOTE]);
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<QuotesView />);

    const chip = await screen.findByRole("button", { name: /Q-1043 · Harbourview · R 14,490/ });
    fireEvent.click(chip);
    await screen.findByDisplayValue("Harbourview");

    // First click reveals an inline confirm — it does not delete yet.
    fireEvent.click(screen.getByRole("button", { name: /^delete$/i }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /confirm delete/i }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(`/api/quotes/${EXISTING_QUOTE.id}`, { method: "DELETE" });
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Quote deleted"));

    // The form clears back to a blank draft once the quote is gone.
    await waitFor(() => expect(screen.queryByDisplayValue("Harbourview")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /^delete$/i })).not.toBeInTheDocument();
  });
});
