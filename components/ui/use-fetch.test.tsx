import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { toast } from "sonner";
import { useFetch } from "@/components/ui/use-fetch";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("useFetch", () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
  });

  it("starts loading, then resolves with the fetched data", async () => {
    global.fetch = vi.fn(async () => jsonResponse({ hello: "world" })) as unknown as typeof fetch;

    const { result } = renderHook(() => useFetch<{ hello: string }>("/api/thing"));

    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeNull();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual({ hello: "world" });
    expect(result.current.error).toBe(false);
  });

  it("a non-OK response sets error and toasts the label", async () => {
    global.fetch = vi.fn(async () => jsonResponse({ error: "nope" }, 500)) as unknown as typeof fetch;

    const { result } = renderHook(() => useFetch("/api/thing", { label: "widgets" }));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(true);
    expect(result.current.data).toBeNull();
    expect(toast.error).toHaveBeenCalledWith("Could not load widgets");
  });

  it("falls back to a generic toast message when no label is given", async () => {
    global.fetch = vi.fn(async () => jsonResponse({}, 500)) as unknown as typeof fetch;

    renderHook(() => useFetch("/api/thing"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not load data"));
  });

  it("refresh() re-fetches and updates data", async () => {
    let call = 0;
    global.fetch = vi.fn(async () => {
      call += 1;
      return jsonResponse({ count: call });
    }) as unknown as typeof fetch;

    const { result } = renderHook(() => useFetch<{ count: number }>("/api/thing"));
    await waitFor(() => expect(result.current.data).toEqual({ count: 1 }));

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.data).toEqual({ count: 2 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
