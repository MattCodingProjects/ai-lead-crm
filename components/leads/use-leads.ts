"use client";

import { useFetch } from "@/components/ui/use-fetch";
import type { LeadApi } from "@/lib/repos/leads";

export function useLeads(initialData?: LeadApi[]) {
  const { data, loading, refresh } = useFetch<LeadApi[]>("/api/leads", { label: "leads", initialData });
  return { leads: data ?? [], loading, refresh };
}
