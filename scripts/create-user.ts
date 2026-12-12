import { prisma } from "../lib/db";
import { hashPassword } from "../lib/auth/passwords";

async function main() {
  const [email, name, password] = process.argv.slice(2);
  if (!email || !name || !password) {
    console.error('Usage: npm run user:create -- <email> "<name>" <password>');
    process.exit(1);
  }
  const passwordHash = await hashPassword(password);
  const user = await prisma.user.upsert({
    where: { email: email.toLowerCase() },
    update: { name, passwordHash, active: true },
    create: { email: email.toLowerCase(), name, passwordHash },
  });
  console.log(`ok: ${user.email}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
