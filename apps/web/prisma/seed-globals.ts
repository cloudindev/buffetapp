/**
 * Production-safe seed: only global catalogs (14 EU allergens + dietary tags). Idempotent.
 *   pnpm db:seed:globals
 * The full demo restaurant lives in prisma/seed.ts (pnpm db:seed).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { pgConfig } from "../src/server/pg-config";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedGlobals } from "../src/server/seed/demo";

const db = new PrismaClient({ adapter: new PrismaPg(pgConfig(process.env.DIRECT_URL || process.env.DATABASE_URL!)) });

seedGlobals(db)
  .then(() => console.log("✓ Global catalogs seeded"))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
