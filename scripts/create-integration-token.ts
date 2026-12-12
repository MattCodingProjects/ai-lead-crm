import { randomBytes } from "crypto";
import { prisma } from "../lib/db";
import { hashToken } from "../lib/integrations/auth";

async function main() {
  const [name] = process.argv.slice(2);
  if (!name) {
    console.error('Usage: npm run token:create -- <name>   (e.g. website-form)');
    process.exit(1);
  }
  const secret = randomBytes(32).toString("hex");
  await prisma.integrationToken.upsert({
    where: { name },
    update: { tokenHash: hashToken(secret), revokedAt: null },
    create: { name, tokenHash: hashToken(secret) },
  });
  console.log(`ok: integration token "${name}" created/rotated.`);
  console.log(`SECRET (shown once — paste into the caller's env):\n${secret}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
