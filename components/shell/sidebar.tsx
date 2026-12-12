"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  FileText,
  Inbox,
  LayoutDashboard,
  Receipt,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";

type NavItem = {
  key: string;
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  live?: boolean;
};

type NavGroup = {
  group: string;
  items: NavItem[];
};

function navGroups(leadCount?: number): NavGroup[] {
  return [
    {
      group: "Overview",
      items: [{ key: "dashboard", href: "/", label: "Dashboard", icon: LayoutDashboard }],
    },
    {
      group: "Pipeline",
      items: [
        { key: "leads", href: "/leads", label: "Leads", icon: Inbox, badge: leadCount },
        { key: "clients", href: "/clients", label: "Clients", icon: Users },
        { key: "quotes", href: "/quotes", label: "Quotes", icon: FileText },
        { key: "invoices", href: "/invoices", label: "Invoices", icon: Receipt },
      ],
    },
    {
      group: "Automation",
      items: [{ key: "agent", href: "/agent", label: "AI Agent", icon: Bot, live: true }],
    },
    {
      group: "Configuration",
      items: [{ key: "settings", href: "/settings", label: "Settings", icon: Settings }],
    },
  ];
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className={
        "flex h-10 items-center gap-[11px] rounded-lg px-3 font-sans text-[13.5px] transition-colors " +
        (active
          ? "bg-[rgba(191,219,254,0.13)] font-semibold text-white"
          : "font-normal text-[rgba(235,240,246,0.72)] hover:bg-white/[0.06]")
      }
    >
      <span className={active ? "inline-flex text-bar-100" : "inline-flex text-[rgba(235,240,246,0.55)]"}>
        <Icon size={17} strokeWidth={active ? 2.1 : 1.8} />
      </span>
      <span className="flex-1">{item.label}</span>
      {item.badge != null && (
        <span className="rounded-full bg-blue-500 px-[7px] py-[1px] font-mono text-[10px] text-white">
          {item.badge}
        </span>
      )}
      {item.live && (
        <span className="h-[6px] w-[6px] rounded-full bg-good shadow-[0_0_8px_rgba(40,167,69,0.7)]" />
      )}
    </Link>
  );
}

// Shared nav content — rendered inside the desktop <aside> and the mobile
// drawer, so the two surfaces can never drift out of sync with each other.
export function SidebarContent({
  user,
  leadCount,
  onNavigate,
}: {
  user: { name: string };
  leadCount?: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <>
      <div className="flex items-center gap-[10px] px-5 pb-[18px] pt-[22px]">
        <span className="h-[30px] w-[30px] flex-shrink-0 overflow-hidden rounded-[7px]">
          <Image
            src="/brand/logo-square.jpeg"
            alt="Greyline"
            width={30}
            height={30}
            className="block h-full w-full object-cover"
          />
        </span>
        <span className="font-serif text-[21px] tracking-[-0.01em]">Greyline</span>
        <span className="mt-[2px] rounded-[4px] border border-[rgba(191,219,254,0.35)] px-[5px] py-[2px] font-mono text-[9px] tracking-[0.14em] text-[#abcbe9]">
          CRM
        </span>
      </div>
      <div className="mx-5 mb-[6px] h-px bg-white/[0.08]" />
      <nav className="flex flex-1 flex-col gap-[18px] overflow-y-auto px-3 py-[10px]">
        {navGroups(leadCount).map((g) => (
          <div key={g.group}>
            <div className="mb-[7px] px-3 font-mono text-[9.5px] uppercase tracking-[0.18em] text-[rgba(235,240,246,0.38)]">
              {g.group}
            </div>
            <div className="flex flex-col gap-[2px]">
              {g.items.map((it) => (
                <NavLink key={it.key} item={it} active={isActive(pathname, it.href)} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-[10px] border-t border-white/[0.08] px-4 pb-[18px] pt-[14px]">
        <Avatar name={user.name || "?"} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="font-sans text-[13px] font-semibold">{user.name}</div>
          <div className="font-mono text-[9.5px] tracking-[0.06em] text-[rgba(235,240,246,0.45)]">
            ADMIN · CAPE TOWN
          </div>
        </div>
        <span className="text-[rgba(235,240,246,0.5)]">
          <Settings size={16} strokeWidth={1.8} />
        </span>
      </div>
    </>
  );
}

export function Sidebar({
  user,
  leadCount,
}: {
  user: { name: string };
  leadCount?: number;
}) {
  return (
    <aside className="hidden h-full w-[228px] flex-shrink-0 flex-col bg-navy-900 text-white lg:flex">
      <SidebarContent user={user} leadCount={leadCount} />
    </aside>
  );
}
