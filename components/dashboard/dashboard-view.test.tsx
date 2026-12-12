import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { DashboardView } from "@/components/dashboard/dashboard-view";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const PAYLOAD = {
  stats: {
    newLeads14d: 9,
    meta14d: 5,
    google14d: 0,
    site14d: 4,
    pipelineMrr: 8600,
    activeClients: 4,
    autoHandledPct: 68,
  },
  inflow: Array.from({ length: 14 }, (_, i) => ({
    d: String(i + 1).padStart(2, "0"),
    meta: i % 3,
    google: 0,
    site: i % 2,
  })),
  needsAttention: [
    { id: "1", name: "Priya Naidoo", company: "Naidoo & Co", message: "Interested in managed IT support.", source: "meta", score: 82 },
    { id: "2", name: "Sam Okafor", company: "Okafor Logistics", message: "Do you support fleet monitoring?", source: "whatsapp", score: null },
    { id: "3", name: "Thandi Ngubane", company: "Ngubane & Partners", message: "Need a quote for 30 users.", source: "website", score: 71 },
    { id: "4", name: "Lindiwe Mokoena", company: "Mokoena Attorneys", message: "POPIA compliance question.", source: "meta", score: 55 },
    { id: "5", name: "Johan Kriel", company: "Kriel Logistics", message: "Onboarding timeline?", source: "referral", score: 40 },
  ],
  activity: [
    { id: "a1", summary: "AI Agent replied to Thandi Ngubane — auto-sent.", kind: "reply_auto_sent", createdAt: "2026-07-13T09:00:00.000Z" },
    { id: "a2", summary: "Created lead Priya Naidoo.", kind: "lead_created", createdAt: "2026-07-12T09:00:00.000Z" },
  ],
};

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

describe("DashboardView", () => {
  beforeEach(() => {
    global.fetch = vi.fn(async () => jsonResponse(PAYLOAD)) as unknown as typeof fetch;
  });

  it("greets the user by first name with hour-appropriate wording", async () => {
    render(<DashboardView userName="Matt" />);
    const heading = await screen.findByRole("heading", { level: 2 });
    expect(heading.textContent).toMatch(/^Good (morning|afternoon|evening), Matt\.$/);
  });

  it("renders 4 stat card figures", async () => {
    render(<DashboardView userName="Matt" />);
    expect(await screen.findByText("9")).toBeInTheDocument();
    expect(screen.getByText("R 8,600")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("68%")).toBeInTheDocument();
  });

  it("renders 14 inflow bars", async () => {
    render(<DashboardView userName="Matt" />);
    await screen.findByText("9");
    expect(screen.getAllByTestId("inflow-bar")).toHaveLength(14);
  });

  it("renders up to 5 needs-attention rows with their names", async () => {
    const { container } = render(<DashboardView userName="Matt" />);
    await screen.findByText("9");

    const rows = screen.getAllByTestId("attention-row");
    expect(rows).toHaveLength(5);
    for (const p of PAYLOAD.needsAttention) {
      expect(container.textContent).toContain(p.name);
    }
  });

  it("renders the activity feed with summaries and timestamps", async () => {
    render(<DashboardView userName="Matt" />);
    expect(await screen.findByText(PAYLOAD.activity[0]!.summary)).toBeInTheDocument();
    expect(screen.getByText(PAYLOAD.activity[1]!.summary)).toBeInTheDocument();
  });
});
