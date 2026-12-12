"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

// Shared fetch-on-mount hook. Replaces the near-identical hand-rolled hooks
// that used to live next to each screen (use-leads, use-clients, etc.) — one
// fetch, one toast-on-failure path, one refresh(). Screens that need
// optimistic local mutation on top of the fetched value (e.g. agent settings
// after a PUT) aren't a fit for this and keep their own state.
//
// Pass `initialData` (server-rendered by the page) to skip the mount fetch:
// the screen paints real content immediately instead of a skeleton, and the
// extra client→API round trip is gone. refresh() still re-fetches live.
export function useFetch<T>(url: string, opts?: { label?: string; initialData?: T }) {
  const initialData = opts?.initialData;
  const [data, setData] = useState<T | null>(initialData ?? null);
  const [loading, setLoading] = useState(initialData === undefined);
  const [error, setError] = useState(false);
  const label = opts?.label;
  // Skip exactly one auto-fetch when seeded with server data.
  const skipInitialFetch = useRef(initialData !== undefined);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        toast.error(label ? `Could not load ${label}` : "Could not load data");
        setError(true);
        setData(null);
        return;
      }
      const json = (await res.json()) as T;
      setData(json);
    } catch {
      toast.error(label ? `Could not load ${label}` : "Could not load data");
      setError(true);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [url, label]);

  useEffect(() => {
    // One-shot fetch-on-mount; no data-fetching library (SWR/React Query) in
    // this stack yet. Skip exactly once when the page seeded us with
    // server-rendered initialData — refresh() still re-fetches live after.
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      return;
    }
    refresh();
  }, [refresh]);

  return { data, loading, error, refresh };
}
