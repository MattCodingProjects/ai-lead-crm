import { prisma } from "../lib/db";
import { listTokens } from "../lib/integrations/token-admin";

async function main() {
  const rows = await listTokens(prisma);
  if (!rows.length) { console.log("(no integration tokens)"); return; }
  for (const r of rows) {
    const state = r.revokedAt ? "REVOKED" : r.rotatedAt ? "rotated" : "active";
    console.log(`${r.name}\t[${state}]\tlastUsed=${r.lastUsedAt?.toISOString() ?? "never"}\trotatedAt=${r.rotatedAt?.toISOString() ?? "-"}`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
