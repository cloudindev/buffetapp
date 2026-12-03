/**
 * E2E environment. The suite runs its own production build on its own port, database and Redis
 * DB index, so it never touches the development data (`pnpm dev` on :3100).
 * Overridable with E2E_PORT, E2E_DATABASE_URL and E2E_REDIS_URL.
 */
import "dotenv/config";

export const E2E_PORT = Number(process.env.E2E_PORT ?? 3200);
export const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${E2E_PORT}`;

function withDbName(url: string, name: string) {
  const u = new URL(url);
  u.pathname = `/${name}`;
  return u.toString();
}

function withRedisDb(url: string, db: number) {
  const u = new URL(url);
  u.pathname = `/${db}`;
  return u.toString();
}

const baseDb = process.env.DATABASE_URL ?? "postgresql://localhost:5432/buffetapp";
const baseRedis = process.env.REDIS_URL ?? "redis://localhost:6379/0";

export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? withDbName(baseDb, "buffetapp_e2e");
export const E2E_REDIS_URL = process.env.E2E_REDIS_URL ?? withRedisDb(baseRedis, 1);

/** Environment for the app server and for scripts run against the E2E database. */
export const serverEnv: Record<string, string> = {
  DATABASE_URL: E2E_DATABASE_URL,
  DIRECT_URL: E2E_DATABASE_URL,
  REDIS_URL: E2E_REDIS_URL,
  APP_URL: BASE_URL,
  NEXT_PUBLIC_APP_URL: BASE_URL,
  ALLOW_TEST_API: "1",
  ALLOW_TEST_API_IN_PROD: "1",
  NEXT_DIST_DIR: ".next-e2e",
  PORT: String(E2E_PORT),
};
