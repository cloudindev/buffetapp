/**
 * Grants access to /admin (BuffetApp staff). Creates the user with an email+password account if it
 * doesn't exist; if it exists, sets the new password only when one is given.
 *   PLATFORM_ADMIN_EMAIL=… PLATFORM_ADMIN_PASSWORD=… [PLATFORM_ADMIN_NAME=…] pnpm tsx scripts/platform-admin.ts
 *   PLATFORM_ADMIN_EMAIL=… PLATFORM_ADMIN_REVOKE=1 pnpm tsx scripts/platform-admin.ts   (removes access)
 * Never commit credentials: pass them through the environment.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { pgConfig } from "../src/server/pg-config";

const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase() ?? "";
const password = process.env.PLATFORM_ADMIN_PASSWORD;
const name = process.env.PLATFORM_ADMIN_NAME?.trim() || "BuffetApp";
const revoke = process.env.PLATFORM_ADMIN_REVOKE === "1";
if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error("PLATFORM_ADMIN_EMAIL is required");
if (password !== undefined && password.length < 8) throw new Error("PLATFORM_ADMIN_PASSWORD must have at least 8 characters");

const db = new PrismaClient({ adapter: new PrismaPg(pgConfig(process.env.DATABASE_URL!)) });

async function main() {
  let user = await db.user.findUnique({ where: { email } });
  if (revoke) {
    if (user) await db.user.update({ where: { id: user.id }, data: { platformAdmin: false } });
    console.log(JSON.stringify({ email, platformAdmin: false, found: !!user }));
  } else {
    let created = false;
    if (!user) {
      if (!password) throw new Error("New user: PLATFORM_ADMIN_PASSWORD is required");
      user = await db.user.create({ data: { email, name, emailVerified: true, platformAdmin: true } });
      created = true;
    } else {
      await db.user.update({ where: { id: user.id }, data: { platformAdmin: true } });
    }
    let passwordSet = false;
    if (password) {
      const hash = await hashPassword(password);
      const acc = await db.account.findFirst({ where: { userId: user.id, providerId: "credential" } });
      if (acc) await db.account.update({ where: { id: acc.id }, data: { password: hash } });
      else await db.account.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: hash } });
      passwordSet = true;
    }
    console.log(JSON.stringify({ email, userId: user.id, created, passwordSet, platformAdmin: true }));
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
