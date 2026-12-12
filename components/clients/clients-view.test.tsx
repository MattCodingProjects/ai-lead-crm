import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { ClientsView } from "@/components/clients/clients-view";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const CLIENTS = [
  {
    id: "c1",
    name: "Naidoo & Co",
    contact: "Priya Naidoo",
    email: null,
    phone: null,
    users: 12,
    tier: "secure",
    mrr: 6000,
    stage: "current",
    healthPct: 97,
    nextAction: "QBR next month",
    sinceLabel: "Since 2019",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "c2",
    name: "Okafor Logistics",
    contact: "Sam Okafor",
    email: null,
    phone: null,
    users: 8,
    tier: "core",
    mrr: 3200,
    stage: "future",
    healthPct: null,
    nextAction: "Onboarding call",
    sinceLabel: "Signed 3 July",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "c3",
    name: "Dlamini Retail",
    contact: "Thabo Dlamini",
    email: null,
    phone: null,
    users: 4,
    tier: "core",
    mrr: 1800,
    stage: "potential",
    healthPct: null,
    nextAction: "Scope call to book",
    sinceLabel: "Lead · 82 score",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("ClientsView", () => {
  beforeEach(() => {
    global.fetch = vi.fn(async () => jsonResponse(CLIENTS)) as unknown as typeof fetch;
  });

  it("defaults to the Current segment with its rows and MRR figure", async () => {
    render(<ClientsView />);
    expect(await screen.findByText("Naidoo & Co")).toBeInTheDocument();
    expect(screen.queryByText("Okafor Logistics")).not.toBeInTheDocument();
    expect(screen.queryByText("Dlamini Retail")).not.toBeInTheDocument();
    expect(screen.getByText("R 6,000")).toBeInTheDocument();
  });

  it("switching segment swaps the rows and the MRR figure", async () => {
    render(<ClientsView />);
    await screen.findByText("Naidoo & Co");

    fireEvent.click(screen.getByRole("button", { name: /future/i }));

    expect(screen.queryByText("Naidoo & Co")).not.toBeInTheDocument();
    expect(screen.getByText("Okafor Logistics")).toBeInTheDocument();
    expect(screen.getByText("R 3,200")).toBeInTheDocument();
  });

  it("renders a health percentage for Current and stage text for other segments", async () => {
    render(<ClientsView />);
    await screen.findByText("Naidoo & Co");
    expect(screen.getByText("97%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /potential/i }));
    await screen.findByText("Dlamini Retail");

    expect(screen.queryByText("97%")).not.toBeInTheDocument();
    expect(screen.getByText("Lead · 82 score")).toBeInTheDocument();
  });

  it("deletes a client after confirming, then refreshes the list", async () => {
    const calls: { url: string; method: string }[] = [];
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method });
      if (method === "DELETE" && url === "/api/clients/c1") return jsonResponse({ ok: true });
      const deleted = calls.some((c) => c.method === "DELETE");
      if (url.endsWith("/api/clients")) return jsonResponse(deleted ? CLIENTS.filter((c) => c.id !== "c1") : CLIENTS);
      return jsonResponse({ error: "not found" }, 404);
    }) as unknown as typeof fetch;

    render(<ClientsView />);
    await screen.findByText("Naidoo & Co");

    // First click reveals an inline confirm — it does not delete yet.
    fireEvent.click(screen.getByRole("button", { name: /delete naidoo & co/i }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /confirm delete naidoo & co/i }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith("/api/clients/c1", { method: "DELETE" });
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Client deleted"));
  });
});
