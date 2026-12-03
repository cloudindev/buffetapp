import "server-only";
import { redis } from "./redis";

/**
 * Server clock. In non-production environments with ALLOW_TEST_API=1 an offset (ms)
 * stored in Redis lets E2E tests "travel in time" (see docs/DECISIONS.md #7).
 */
export async function now(): Promise<Date> {
  if (testApiEnabled()) {
    const off = await redis.get("test:clock:offset");
    if (off) return new Date(Date.now() + Number(off));
  }
  return new Date();
}

export function testApiEnabled() {
  return process.env.ALLOW_TEST_API === "1" && process.env.NODE_ENV !== "production"
    ? true
    : process.env.ALLOW_TEST_API === "1" && process.env.ALLOW_TEST_API_IN_PROD === "1";
}

export async function setClock(target: Date | null) {
  if (!target) await redis.del("test:clock:offset");
  else await redis.set("test:clock:offset", String(target.getTime() - Date.now()));
}
