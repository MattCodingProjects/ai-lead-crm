"use client";

import { useFetch } from "@/components/ui/use-fetch";

export type ReplySettingsApi = {
  id: string;
  signature: string;
  subject: string;
  agentGuidance: string;
  serviceIntros: Record<string, string>;
  updatedAt: string;
};

export function useReplySettings() {
  const { data, loading, refresh } = useFetch<ReplySettingsApi>("/api/settings/reply", { label: "settings" });
  return { settings: data, loading, refresh };
}
