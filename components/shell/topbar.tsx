"use client";

import { usePathname } from "next/navigation";
import { GlobalSearch } from "@/components/shell/global-search";
import { NotificationsBell } from "@/components/shell/notifications-bell";

const SCREEN_LABELS: Record<string, string> = {
  "/": "Dashboard",
  "/leads": "Leads",
  "/clients": "Clients",
  "/quotes": "Quotes",
  "/agent": "AI Agent",
};

function screenLabel(pathname: string): string {
  if (SCREEN_LABELS[pathname]) return SCREEN_LABELS[pathname];
  const root = "/" + (pathname.split("/")[1] ?? "");
  return SCREEN_LABELS[root] ?? "Dashboard";
}

export function Topbar({ agentOn = true }: { agentOn?: boolean }) {
  const pathname = usePathname();
  const crumb = screenLabel(pathname);

  return (
    <header className="hidden h-[58px] flex-shrink-0 items-center justify-between border-b border-border bg-white px-[26px] lg:flex">
      <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-[#7a7a80]">
        <span className="text-[#c8c8ce]">Greyline CRM</span>
        <span className="text-[#c8c8ce]">/</span>
        <span className="text-[#1d1d1f]">{crumb}</span>
      </div>
      <div className="flex items-center gap-3">
        <GlobalSearch />
        <span
          className={
            "inline-flex items-center gap-[7px] rounded-full border px-3 py-[5px] " +
            (agentOn
              ? "border-[rgba(40,167,69,0.25)] bg-[rgba(40,167,69,0.08)]"
              : "border-border bg-[#f4f4f6]")
          }
        >
          <span className={"h-[6px] w-[6px] rounded-full " + (agentOn ? "bg-good" : "bg-[#c8c8ce]")} />
          <span
            className={
              "font-mono text-[10px] uppercase tracking-[0.08em] " +
              (agentOn ? "text-[#1b7a35]" : "text-[#7a7a80]")
            }
          >
            Agent {agentOn ? "active" : "paused"}
          </span>
        </span>
        <NotificationsBell />
      </div>
    </header>
  );
}
