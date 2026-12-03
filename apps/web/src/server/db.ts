import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { pgConfig } from "./pg-config";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaPg(pgConfig(process.env.DATABASE_URL!));
  return new PrismaClient({ adapter });
}

/** Raw Prisma client. Prefer `tenantDb(ctx)` for tenant-scoped data access. */
export const prisma = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export type Db = typeof prisma;
export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
