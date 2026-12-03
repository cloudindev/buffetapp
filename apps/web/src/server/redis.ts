import "server-only";
import Redis from "ioredis";

const url = process.env.REDIS_URL ?? process.env.KV_URL ?? "redis://localhost:6379/0";

const g = globalThis as unknown as { redis?: Redis; redisPub?: Redis };

function make(name: string) {
  const r = new Redis(url, { maxRetriesPerRequest: 3, lazyConnect: false, connectionName: name });
  r.on("error", (e) => console.error(`[redis:${name}]`, e.message));
  return r;
}

/** General purpose client (rate-limits, locks, kv). */
export const redis = g.redis ?? make("main");
/** Publisher client. Subscribers are created per process in realtime/bus.ts. */
export const redisPub = g.redisPub ?? make("pub");
if (process.env.NODE_ENV !== "production") {
  g.redis = redis;
  g.redisPub = redisPub;
}

export function newSubscriber() {
  return make("sub");
}

/** Distributed lock (SET NX PX). Returns a release function or null if busy. */
export async function acquireLock(key: string, ttlMs = 10_000): Promise<(() => Promise<void>) | null> {
  const token = Math.random().toString(36).slice(2);
  const ok = await redis.set(`lock:${key}`, token, "PX", ttlMs, "NX");
  if (ok !== "OK") return null;
  return async () => {
    await redis.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      1,
      `lock:${key}`,
      token,
    );
  };
}

/** Fixed-window rate limit with lockout. Returns {allowed, retryAfterSec}. */
export async function rateLimit(key: string, limit: number, windowSec: number, lockoutSec = windowSec) {
  const lockKey = `rl:lock:${key}`;
  const ttl = await redis.ttl(lockKey);
  if (ttl > 0) return { allowed: false, remaining: 0, retryAfterSec: ttl };
  const k = `rl:${key}`;
  const n = await redis.incr(k);
  if (n === 1) await redis.expire(k, windowSec);
  if (n > limit) {
    await redis.set(lockKey, "1", "EX", lockoutSec);
    await redis.del(k);
    return { allowed: false, remaining: 0, retryAfterSec: lockoutSec };
  }
  return { allowed: true, remaining: limit - n, retryAfterSec: 0 };
}

/** Counts a failure; locks after `limit` failures within window. */
export async function registerFailure(key: string, limit: number, windowSec: number, lockoutSec: number) {
  const k = `fail:${key}`;
  const n = await redis.incr(k);
  if (n === 1) await redis.expire(k, windowSec);
  if (n >= limit) {
    await redis.set(`fail:lock:${key}`, "1", "EX", lockoutSec);
    await redis.del(k);
    return { locked: true, remaining: 0 };
  }
  return { locked: false, remaining: limit - n };
}
export async function isLocked(key: string) {
  const ttl = await redis.ttl(`fail:lock:${key}`);
  return ttl > 0 ? ttl : 0;
}
export async function clearFailures(key: string) {
  await redis.del(`fail:${key}`);
}
