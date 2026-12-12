// Pure, no IO — the queue route's math lives here so it can be unit tested
// without spinning up Postgres.

const SENT_STATES = new Set(["auto_sent", "approved", "edited"]);

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

export type ReplyForStats = {
  state: string;
  confidence: number;
  createdAt: Date;
  sentAt: Date | null;
};

export type QueueStats = {
  handledWeek: number;
  avgConfidence: number;
  awaiting: number;
  medianResponseMin: number;
};

// last14d: replies created in the last 14 days (drives avgConfidence and the
// displayed queue). sentLast7d: sent-state replies with sentAt in the last 7
// days (drives handledWeek). allAwaiting/allSent: all-time, independent of
// the 14-day window (awaiting and medianResponseMin are all-time metrics).
export function computeQueueStats(input: {
  last14d: ReplyForStats[];
  sentLast7d: ReplyForStats[];
  allAwaitingCount: number;
  allSent: ReplyForStats[];
}): QueueStats {
  const avgConfidence = input.last14d.length
    ? Math.round(input.last14d.reduce((sum, r) => sum + r.confidence, 0) / input.last14d.length)
    : 0;

  const responseMinutes = input.allSent
    .filter((r) => SENT_STATES.has(r.state) && r.sentAt)
    .map((r) => (r.sentAt!.getTime() - r.createdAt.getTime()) / 60000);

  return {
    handledWeek: input.sentLast7d.filter((r) => SENT_STATES.has(r.state)).length,
    avgConfidence,
    awaiting: input.allAwaitingCount,
    medianResponseMin: Math.round(median(responseMinutes)),
  };
}
