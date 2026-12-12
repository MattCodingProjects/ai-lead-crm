import { Bot, Inbox, TrendingUp, Users } from "lucide-react";
import { StatCard } from "@/components/ui/stat-card";
import { MonoLabel } from "@/components/ui/mono-label";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtR } from "@/lib/format";
import type { DashboardStats } from "@/lib/dashboard";

function StatCardSkeleton({ label }: { label: string }) {
  return (
    <div className="relative overflow-hidden rounded-[10px] border border-border bg-white px-5 py-[18px] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <MonoLabel>{label}</MonoLabel>
      <Skeleton className="mt-[12px] h-[32px] w-[72px]" />
      <Skeleton className="mt-[9px] h-[10px] w-[85%]" />
    </div>
  );
}

export function StatRow({ stats, loading }: { stats: DashboardStats; loading?: boolean }) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 lg:grid-cols-4">
        <StatCardSkeleton label="New leads · 14 days" />
        <StatCardSkeleton label="Pipeline value" />
        <StatCardSkeleton label="Active clients" />
        <StatCardSkeleton label="AI auto-handled" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
        label="New leads · 14 days"
        icon={<Inbox size={15} strokeWidth={1.8} />}
        figure={stats.newLeads14d}
        sub={`${stats.meta14d} Meta · ${stats.google14d} Google · ${stats.site14d} website`}
      />
      <StatCard
        label="Pipeline value"
        icon={<TrendingUp size={15} strokeWidth={1.8} />}
        figure={fmtR(stats.pipelineMrr)}
        sub="per month, across the open pipeline"
      />
      <StatCard
        label="Active clients"
        icon={<Users size={15} strokeWidth={1.8} />}
        figure={stats.activeClients}
        sub="under active retainer"
      />
      <StatCard
        label="AI auto-handled"
        icon={<Bot size={15} strokeWidth={1.8} />}
        figure={`${stats.autoHandledPct}%`}
        sub="of new leads, last 14 days"
        accent="var(--blue-600)"
      />
    </div>
  );
}
