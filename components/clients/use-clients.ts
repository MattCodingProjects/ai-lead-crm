"use client";

import { useFetch } from "@/components/ui/use-fetch";
import type { ClientApi } from "@/lib/repos/clients";

// Fetches the full client list once; the screen filters/aggregates
// client-side because the segment counts and MRR figures need all three
// stages at the same time (see clients-view.tsx).
export function useClients() {
  const { data, loading, refresh } = useFetch<ClientApi[]>("/api/clients", { label: "clients" });
  return { clients: data ?? [], loading, refresh };
}
