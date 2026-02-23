import "dotenv/config";
import { hash } from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SEED_GM_EMAIL;
  const password = process.env.SEED_GM_PASSWORD;

  if (!email || !password) {
    console.error("SEED_GM_EMAIL and SEED_GM_PASSWORD must be set in .env");
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`GM account already exists: ${email}`);
    return;
  }

  const passwordHash = await hash(password, 12);
  const gm = await prisma.user.create({
    data: {
      email,
      passwordHash,
      name: "Game Master",
      role: "GM",
    },
  });

  console.log(`Created GM account: ${gm.email} (${gm.id})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
