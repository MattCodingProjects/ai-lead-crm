"use client";

import { useFetch } from "@/components/ui/use-fetch";
import type { InvoiceApi } from "@/lib/repos/invoices";

export function useInvoices() {
  const { data, loading, refresh } = useFetch<InvoiceApi[]>("/api/invoices", { label: "invoices" });
  return { invoices: data ?? [], loading, refresh };
}
