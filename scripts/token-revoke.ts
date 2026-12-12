import { prisma } from "../lib/db";
import { revokeToken } from "../lib/integrations/token-admin";

async function main() {
  const [name] = process.argv.slice(2);
  if (!name) { console.error('Usage: npm run token:revoke -- <name>'); process.exit(1); }
  const ok = await revokeToken(prisma, name);
  if (!ok) { console.error(`no such token: "${name}"`); process.exit(1); }
  console.log(`ok: revoked "${name}" — all secrets for it are now invalid.`);
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
