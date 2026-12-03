import { testApiEnabled } from "@/server/clock";
import { handler, json } from "@/server/http";
import { redis } from "@/server/redis";

/** E2E only: clears rate limits / lockouts so tests are independent. */
export const POST = handler(async () => {
  if (!testApiEnabled()) return json({ error: "Not found" }, 404);
  const keys = [...(await redis.keys("rl:*")), ...(await redis.keys("fail:*")), ...(await redis.keys("lock:*"))];
  if (keys.length) await redis.del(...keys);
  return json({ ok: true, cleared: keys.length });
});
