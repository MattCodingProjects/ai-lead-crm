"use client";

import { useState } from "react";
import Image from "next/image";
import { Menu, X } from "lucide-react";
import { SidebarContent } from "@/components/shell/sidebar";

// Mobile-only top bar (logo + hamburger) and the slide-in drawer it opens.
// The drawer reuses SidebarContent so the nav list can never drift from the
// desktop sidebar. Hidden entirely at lg+, where the real Sidebar takes over.
export function MobileNav({
  user,
  leadCount,
}: {
  user: { name: string };
  leadCount?: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="lg:hidden">
      <div className="flex h-14 flex-shrink-0 items-center justify-between border-b border-border bg-navy-900 px-4 text-white">
        <div className="flex items-center gap-[10px]">
          <span className="h-[26px] w-[26px] flex-shrink-0 overflow-hidden rounded-[6px]">
            <Image
              src="/brand/logo-square.jpeg"
              alt="Greyline"
              width={26}
              height={26}
              className="block h-full w-full object-cover"
            />
          </span>
          <span className="font-serif text-[18px] tracking-[-0.01em]">Greyline</span>
        </div>
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setOpen(true)}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-white"
        >
          <Menu size={20} strokeWidth={1.9} />
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-[rgba(13,27,42,0.45)]" onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 flex w-[260px] max-w-[80vw] flex-col bg-navy-900 text-white shadow-[0_0_40px_rgba(0,0,0,0.35)]"
          >
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
              className="absolute right-3 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-[rgba(235,240,246,0.7)]"
            >
              <X size={18} strokeWidth={1.9} />
            </button>
            <SidebarContent user={user} leadCount={leadCount} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
