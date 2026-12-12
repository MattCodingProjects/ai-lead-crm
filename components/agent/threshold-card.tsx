"use client";

import type { AgentQueueItemApi } from "@/components/agent/agent-view";

export function ThresholdCard({
  value,
  onChange,
  onCommit,
  items,
}: {
  value: number;
  onChange: (value: number) => void;
  onCommit: () => void;
  items: AgentQueueItemApi[];
}) {
  const autoCount = items.filter((i) => i.confidence >= value).length;
  // "Remaining" only counts replies that actually still need a human
  // decision. Filtering to items.length - autoCount over-counts here: it
  // would include already-sent/approved/rejected items whenever the slider
  // moves above their confidence, making handled replies look like they're
  // still waiting.
  const remaining = items.filter((i) => i.state === "awaiting_approval" && i.confidence < value).length;

  return (
    <div className="rounded-xl bg-navy-900 px-5 py-[18px] text-white shadow-[0_4px_16px_rgba(13,27,42,0.18)]">
      <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#bfdbfe]">Auto-send threshold</div>
      <div className="mt-3 flex items-baseline gap-[6px]">
        <span className="font-serif text-[44px] leading-none">{value}%</span>
        <span className="font-mono text-[10px] text-white/50">confidence</span>
      </div>
      <input
        type="range"
        min={50}
        max={99}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onMouseUp={onCommit}
        onTouchEnd={onCommit}
        onBlur={onCommit}
        aria-label="Auto-send threshold"
        className="mt-[14px] w-full"
        style={{ accentColor: "#4a90d9" }}
      />
      <div data-testid="threshold-copy" className="mt-3 text-xs leading-[1.6] text-white/65">
        At <b className="text-white">{value}%</b>, <b className="text-white">{autoCount}</b> of the last{" "}
        {items.length} replies would auto-send. Everything below waits for a human —{" "}
        <b className="text-white">{remaining}</b> in the queue right now.
      </div>
    </div>
  );
}
