import { auth } from "@/auth";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { getDashboardData } from "@/lib/repos/dashboard";

export default async function DashboardPage() {
  const [session, data] = await Promise.all([auth(), getDashboardData()]);
  const firstName = (session?.user?.name ?? "").trim().split(/\s+/)[0] || "there";
  return <DashboardView userName={firstName} initialData={data} />;
}
