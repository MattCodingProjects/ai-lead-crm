"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity as ActivityIcon,
  Bell,
  Bot,
  FileText,
  Inbox,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { useFetch } from "@/components/ui/use-fetch";
import { relTime } from "@/lib/format";
import type { NotificationsData, NotificationItem } from "@/lib/repos/notifications";

const KIND_ICONS: Record<string, LucideIcon> = {
  lead: Inbox,
  lead_created: Inbox,
  reply: Bot,
  reply_auto_sent: Bot,
  lead_qualified: UserCheck,
  quote_created: FileText,
};

export function NotificationsBell() {
  const router = useRouter();
  const { data, refresh } = useFetch<NotificationsData>("/api/notifications", { label: "notifications" });
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const items = data?.items ?? [];
  const actionCount = data?.actionCount ?? 0;

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) refresh(); // freshen on open
  }

  function go(item: NotificationItem) {
    setOpen(false);
    router.push(item.href);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={`Notifications${actionCount > 0 ? ` — ${actionCount} needing attention` : ""}`}
        aria-expanded={open}
        className="relative inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg text-[#7a7a80] hover:bg-[#f4f4f6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
      >
        <Bell size={18} strokeWidth={1.8} />
        {actionCount > 0 && (
          <span className="absolute right-[7px] top-[6px] h-[7px] w-[7px] rounded-full border-[1.5px] border-white bg-blue-500" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-[40px] z-50 max-h-[70vh] w-[340px] overflow-y-auto rounded-lg border border-border bg-white shadow-[0_16px_44px_rgba(13,27,42,0.18)]">
          <div className="flex items-center justify-between border-b border-border px-4 py-[10px]">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7a7a80]">Needs attention</span>
            {actionCount > 0 && (
              <span className="rounded-full bg-bar-050 px-[7px] py-[1px] font-mono text-[10px] text-navy-600">
                {actionCount}
              </span>
            )}
          </div>

          {items.length === 0 ? (
            <div className="px-4 py-6 text-center text-[12.5px] text-[#7a7a80]">You&apos;re all caught up.</div>
          ) : (
            <div className="py-1">
              {items.map((item) => {
                const Icon = KIND_ICONS[item.kind] ?? ActivityIcon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item)}
                    className="flex w-full items-start gap-3 px-4 py-[9px] text-left hover:bg-[#f4f4f6] focus-visible:bg-[#f4f4f6] focus-visible:outline-none"
                  >
                    <span
                      className={
                        "mt-[1px] flex h-[24px] w-[24px] flex-shrink-0 items-center justify-center rounded-full border " +
                        (item.actionable
                          ? "border-[#abcbe9] bg-bar-050 text-navy-600"
                          : "border-border bg-[#f4f4f6] text-[#7a7a80]")
                      }
                    >
                      <Icon size={12} strokeWidth={1.9} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] leading-[1.45] text-[#3a3a3f]">{item.text}</span>
                      <span className="mt-[2px] block font-mono text-[10px] text-[#c8c8ce]">{relTime(item.createdAt)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              router.push("/");
            }}
            className="block w-full border-t border-border px-4 py-[10px] text-left text-[12px] text-navy-600 hover:bg-[#f4f4f6] focus-visible:bg-[#f4f4f6] focus-visible:outline-none"
          >
            View all activity →
          </button>
        </div>
      )}
    </div>
  );
}
