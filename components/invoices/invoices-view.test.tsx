import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { InvoicesView } from "@/components/invoices/invoices-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const INVOICES = [
  {
    id: "inv-1",
    number: "IN-1001",
    clientId: "c1",
    quoteId: "quote-1",
    company: "Harbourview",
    contact: "Jane Smith",
    email: null,
    lineItems: [],
    subtotal: 4500,
    vat: 675,
    total: 5175,
    status: "sent",
    issuedAt: "2026-07-01T00:00:00.000Z",
    dueAt: "2026-07-15T00:00:00.000Z",
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
  },
  {
    id: "inv-2",
    number: "IN-1002",
    clientId: "c2",
    quoteId: "quote-2",
    company: "Okafor Logistics",
    contact: "Sam Okafor",
    email: null,
    lineItems: [],
    subtotal: 3200,
    vat: 480,
    total: 3680,
    status: "paid",
    issuedAt: "2026-06-20T00:00:00.000Z",
    dueAt: "2026-07-04T00:00:00.000Z",
    createdAt: "2026-06-20T00:00:00.000Z",
    updatedAt: "2026-06-20T00:00:00.000Z",
  },
];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("InvoicesView", () => {
  beforeEach(() => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/invoices")) {
        return jsonResponse(INVOICES);
      }
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;
    vi.spyOn(window, "open").mockImplementation(() => null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a row for each invoice from the fetched payload", async () => {
    render(<InvoicesView />);

    expect(await screen.findByText("IN-1001")).toBeInTheDocument();
    expect(screen.getByText("Harbourview")).toBeInTheDocument();
    expect(screen.getByText("R 5,175")).toBeInTheDocument();
    expect(screen.getByText("Sent")).toBeInTheDocument();

    expect(screen.getByText("IN-1002")).toBeInTheDocument();
    expect(screen.getByText("Okafor Logistics")).toBeInTheDocument();
    expect(screen.getByText("Paid")).toBeInTheDocument();
  });

  it("Download opens the invoice's pdf route", async () => {
    render(<InvoicesView />);
    await screen.findByText("IN-1001");

    const downloadButtons = screen.getAllByRole("button", { name: /download/i });
    fireEvent.click(downloadButtons[0]);

    expect(window.open).toHaveBeenCalledWith("/api/invoices/inv-1/pdf", "_blank");
  });

  it("shows an empty state when there are no invoices", async () => {
    global.fetch = vi.fn(async () => jsonResponse([])) as unknown as typeof fetch;
    render(<InvoicesView />);

    expect(await screen.findByText(/no invoices yet/i)).toBeInTheDocument();
  });

  it("shows a loading skeleton while fetching, then rows once loaded", async () => {
    let resolveFetch!: (res: Response) => void;
    global.fetch = vi.fn(
      () => new Promise<Response>((resolve) => { resolveFetch = resolve; }),
    ) as unknown as typeof fetch;

    render(<InvoicesView />);

    expect(screen.getByRole("status", { name: /loading/i })).toBeInTheDocument();
    expect(screen.queryByText("IN-1001")).not.toBeInTheDocument();

    resolveFetch(jsonResponse(INVOICES));

    expect(await screen.findByText("IN-1001")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: /loading/i })).not.toBeInTheDocument();
  });

  it("deletes an invoice after confirming, then refreshes the list", async () => {
    const calls: { url: string; method: string }[] = [];
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method });
      if (method === "DELETE" && url === "/api/invoices/inv-1") return jsonResponse({ ok: true });
      const deleted = calls.some((c) => c.method === "DELETE");
      if (url.endsWith("/api/invoices")) return jsonResponse(deleted ? INVOICES.filter((i) => i.id !== "inv-1") : INVOICES);
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<InvoicesView />);
    await screen.findByText("IN-1001");

    // First click reveals an inline confirm — it does not delete yet.
    fireEvent.click(screen.getByRole("button", { name: /delete in-1001/i }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /confirm delete in-1001/i }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith("/api/invoices/inv-1", { method: "DELETE" });
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Invoice deleted"));
    await waitFor(() => expect(screen.queryByText("IN-1001")).not.toBeInTheDocument());
  });
});
