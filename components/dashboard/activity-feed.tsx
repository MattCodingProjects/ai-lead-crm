import { Activity as ActivityIcon, Bot, FileText, Inbox, UserCheck, type LucideIcon } from "lucide-react";
import { MonoLabel } from "@/components/ui/mono-label";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { relTime } from "@/lib/format";
import type { ActivityRow } from "@/lib/dashboard";

const KIND_ICONS: Record<string, LucideIcon> = {
  lead_created: Inbox,
  reply_auto_sent: Bot,
  lead_qualified: UserCheck,
  quote_created: FileText,
};

export function ActivityFeed({ items, loading }: { items: ActivityRow[]; loading?: boolean }) {
  return (
    <div className="rounded-[10px] border border-border bg-white px-5 py-[18px] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <MonoLabel className="mb-[14px]">Activity</MonoLabel>
      {loading ? (
        <SkeletonRows count={4} height={44} />
      ) : items.length === 0 ? (
        <EmptyState kicker="No activity" title="No activity yet" description="Actions will appear here as they happen." />
      ) : (
        <div className="flex flex-col">
          {items.map((item, i) => {
            const Icon = KIND_ICONS[item.kind] ?? ActivityIcon;
            const last = i === items.length - 1;
            return (
              <div key={item.id} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span className="flex h-[26px] w-[26px] flex-shrink-0 items-center justify-center rounded-full border border-border bg-[#f4f4f6] text-[#7a7a80]">
                    <Icon size={13} strokeWidth={1.9} />
                  </span>
                  {!last && <span className="my-[3px] w-px flex-1 bg-[#e0e0e4]" />}
                </div>
                <div className={last ? "" : "pb-4"}>
                  <div className="text-[13px] leading-[1.5] text-[#3a3a3f]">{item.summary}</div>
                  <div className="mt-[3px] font-mono text-[10px] text-[#c8c8ce]">{relTime(item.createdAt)}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
