import { prisma } from "../lib/db";
import { rotateToken } from "../lib/integrations/token-admin";

async function main() {
  const [name] = process.argv.slice(2);
  if (!name) { console.error('Usage: npm run token:rotate -- <name>'); process.exit(1); }
  const res = await rotateToken(prisma, name);
  if (!res) { console.error(`no such token: "${name}"`); process.exit(1); }
  console.log(`ok: rotated "${name}". The previous secret stays valid for the grace window (48h).`);
  console.log(`NEW SECRET (shown once — paste into the caller's env):\n${res.secret}`);
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
