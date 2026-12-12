// Polling fallback for Meta lead ads — covers the gap if the webhook is
// down or not yet subscribed. Shares the same map + idempotent-create path
// as the webhook (lib/integrations/meta.ts ingestMetaLeadgen), so a lead
// picked up here and later redelivered by the webhook (or vice versa)
// collapses to a single row.
import { ingestMetaLeadgen, type MetaLeadgen } from "@/lib/integrations/meta";
import { runAgentForLead } from "@/lib/agent/run";

const GRAPH_BASE = "https://graph.facebook.com/v21.0";
const MAX_PAGES = 10; // sane cap — a healthy poll cadence should never need this many

async function pollForm(formId: string, accessToken: string): Promise<{ created: number; skipped: number }> {
  let url: string | null = `${GRAPH_BASE}/${formId}/leads?fields=field_data,created_time,campaign_name&limit=50&access_token=${accessToken}`;
  let created = 0;
  let skipped = 0;
  let pages = 0;

  while (url && pages < MAX_PAGES) {
    const res: Response = await fetch(url);
    if (!res.ok) {
      throw new Error(`Meta graph fetch failed for form ${formId}: ${res.status}`);
    }
    const body: { data?: MetaLeadgen[]; paging?: { next?: string } } = await res.json();
    const rows = Array.isArray(body.data) ? body.data : [];

    for (const row of rows) {
      const result = await ingestMetaLeadgen(row);
      if (result.created) {
        created += 1;
        // This script runs outside any HTTP request scope, so after() from
        // next/server isn't available (and wouldn't help — there's no
        // response to unblock) — run the agent inline, same as before.
        await runAgentForLead(result.leadId);
      } else {
        skipped += 1;
      }
    }

    // paging.next is a full pre-authenticated URL from Meta — use as-is.
    url = body.paging?.next ?? null;
    pages += 1;
  }

  return { created, skipped };
}

async function main() {
  const formIds = (process.env.META_FORM_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const accessToken = process.env.META_PAGE_ACCESS_TOKEN;

  if (formIds.length === 0) {
    console.error("META_FORM_IDS is empty — nothing to poll");
    process.exit(1);
  }
  if (!accessToken) {
    console.error("META_PAGE_ACCESS_TOKEN is not set");
    process.exit(1);
  }

  let totalCreated = 0;
  let totalSkipped = 0;
  let failures = 0;

  for (const formId of formIds) {
    try {
      const { created, skipped } = await pollForm(formId, accessToken);
      totalCreated += created;
      totalSkipped += skipped;
      console.log(`form ${formId}: created=${created} skipped=${skipped}`);
    } catch (err) {
      failures += 1;
      console.error(`form ${formId}: fetch failed`, err);
    }
  }

  console.log(`total: created=${totalCreated} skipped=${totalSkipped}`);
  if (failures > 0) process.exit(1);
}

main();
