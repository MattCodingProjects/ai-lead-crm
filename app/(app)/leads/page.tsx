import { LeadsView } from "@/components/leads/leads-view";
import { listLeads } from "@/lib/repos/leads";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string }>;
}) {
  const [{ lead }, leads] = await Promise.all([searchParams, listLeads()]);
  return <LeadsView initialData={leads} initialSelectedId={lead ?? null} />;
}
