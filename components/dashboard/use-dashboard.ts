"use client";

import { useFetch } from "@/components/ui/use-fetch";
import type { DashboardApi } from "@/lib/dashboard";

const EMPTY: DashboardApi = {
  stats: { newLeads14d: 0, meta14d: 0, google14d: 0, site14d: 0, pipelineMrr: 0, activeClients: 0, autoHandledPct: 0 },
  inflow: [],
  needsAttention: [],
  activity: [],
};

export function useDashboard(initialData?: DashboardApi) {
  const { data, loading, refresh } = useFetch<DashboardApi>("/api/dashboard", { label: "dashboard", initialData });
  return { data: data ?? EMPTY, loading, refresh };
}
