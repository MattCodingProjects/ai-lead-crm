"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHead } from "@/components/ui/page-head";
import { StatRow } from "@/components/dashboard/stat-row";
import { InflowChart } from "@/components/dashboard/inflow-chart";
import { NeedsAttention } from "@/components/dashboard/needs-attention";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { useDashboard } from "@/components/dashboard/use-dashboard";
import type { DashboardApi } from "@/lib/dashboard";

function greetingWord(now: Date): "morning" | "afternoon" | "evening" {
  const hour = now.getHours();
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

// Neutral placeholder shown for the one render before the client clock is
// known — same DOM shape as the real content, so no layout shift on swap.
const FALLBACK_GREETING_WORD = "day";
const FALLBACK_KICKER = " ";

export function DashboardView({ userName, initialData }: { userName: string; initialData?: DashboardApi }) {
  const router = useRouter();
  const { data, loading } = useDashboard(initialData);
  // Server and browser clocks (and timezones) can disagree, so the
  // hour-based greeting and kicker date are computed client-side only,
  // after mount, to avoid a hydration mismatch.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // Deliberately deferring this read to a client-only effect (see comment
    // above) to avoid a server/client clock hydration mismatch — this is
    // the legitimate exception the lint rule allows, not the fetch-effect
    // case in use-leads.ts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(new Date());
  }, []);
  const greeting = `Good ${now ? greetingWord(now) : FALLBACK_GREETING_WORD}, ${userName}.`;

  return (
    <div>
      <PageHead
        kicker={now ? format(now, "EEEE · d MMMM yyyy") : FALLBACK_KICKER}
        title={greeting}
        accentWord={userName}
        actions={
          <>
            <Button variant="outline" disabled title="Wired in a later task">
              <Download size={15} /> Export
            </Button>
            <Button variant="navy" onClick={() => router.push("/quotes")}>
              <FileText size={15} /> New quote
            </Button>
          </>
        }
      />

      <StatRow stats={data.stats} loading={loading} />

      <div className="mt-[14px] flex flex-col gap-[14px] lg:grid lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <div className="flex flex-col gap-[14px]">
          <InflowChart data={data.inflow} loading={loading} />
          <NeedsAttention rows={data.needsAttention} loading={loading} onOpenLeads={() => router.push("/leads")} />
        </div>
        <ActivityFeed items={data.activity} loading={loading} />
      </div>
    </div>
  );
}
