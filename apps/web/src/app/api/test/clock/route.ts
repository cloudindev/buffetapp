import { z } from "zod";
import { setClock, testApiEnabled, now } from "@/server/clock";
import { handler, json } from "@/server/http";

/** E2E only (ALLOW_TEST_API=1, never in production): set or advance the server clock. */
export const POST = handler(async (req: Request) => {
  if (!testApiEnabled()) return json({ error: "Not found" }, 404);
  const b = z.object({ at: z.string().datetime().nullable().optional(), advanceMinutes: z.number().optional() }).parse(await req.json());
  if (b.advanceMinutes != null) {
    const cur = await now();
    await setClock(new Date(cur.getTime() + b.advanceMinutes * 60_000));
  } else {
    await setClock(b.at ? new Date(b.at) : null);
  }
  return json({ now: (await now()).toISOString() });
});

export const GET = handler(async () => {
  if (!testApiEnabled()) return json({ error: "Not found" }, 404);
  return json({ now: (await now()).toISOString() });
});
