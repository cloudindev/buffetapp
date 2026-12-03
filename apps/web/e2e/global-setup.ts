import { execSync } from "node:child_process";
import path from "node:path";
import { Client } from "pg";
import Redis from "ioredis";
import { E2E_DATABASE_URL, E2E_REDIS_URL, serverEnv } from "./env";

const webDir = path.resolve(__dirname, "..");

async function ensureDatabase() {
  const target = new URL(E2E_DATABASE_URL);
  const name = target.pathname.slice(1);
  const admin = new URL(E2E_DATABASE_URL);
  admin.pathname = "/postgres";
  const c = new Client({ connectionString: admin.toString() });
  await c.connect();
  try {
    const { rowCount } = await c.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (!rowCount) await c.query(`CREATE DATABASE "${name.replace(/"/g, "")}"`);
  } finally {
    await c.end();
  }
}

/** Fresh demo data, empty Redis DB and real time before every run. */
export default async function globalSetup() {
  if (process.env.E2E_SKIP_SEED) return;
  await ensureDatabase();
  const env = { ...process.env, ...serverEnv };
  execSync("pnpm prisma migrate deploy", { cwd: webDir, env, stdio: "inherit" });
  execSync("pnpm tsx prisma/seed.ts", { cwd: webDir, env, stdio: "inherit" });
  const redis = new Redis(E2E_REDIS_URL);
  try {
    await redis.flushdb();
  } finally {
    redis.disconnect();
  }
}
