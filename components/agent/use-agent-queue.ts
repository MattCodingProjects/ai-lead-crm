"use client";

import { useFetch } from "@/components/ui/use-fetch";
import type { AgentQueueItemApi, AgentQueueStats } from "@/components/agent/agent-view";

type QueueApi = { stats: AgentQueueStats; items: AgentQueueItemApi[] };

// Agent settings (threshold + channel toggles) aren't migrated here — they
// need optimistic local mutation after a PUT (instant slider/toggle
// feedback, with rollback on failure) that useFetch's read-only `data`
// doesn't support, so agent-view.tsx keeps that fetch bespoke.
export function useAgentQueue() {
  const { data, loading, refresh } = useFetch<QueueApi>("/api/agent/queue", { label: "the response queue" });
  return { stats: data?.stats ?? null, items: data?.items ?? [], loading, refresh };
}
