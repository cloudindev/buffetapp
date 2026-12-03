import { z } from "zod";
import { prisma } from "@/server/db";
import { getDevice } from "@/server/context";
import { handler, json } from "@/server/http";
import { now } from "@/server/clock";

const body = z.object({ battery: z.number().min(0).max(100).nullable().optional(), charging: z.boolean().nullable().optional(), appVersion: z.string().max(40).optional() });

export const POST = handler(async (req: Request) => {
  const d = await getDevice();
  if (!d) return json({ paired: false }, 401);
  const b = body.parse(await req.json().catch(() => ({})));
  await prisma.device.update({ where: { id: d.id }, data: { lastSeenAt: await now(), battery: b.battery == null ? undefined : Math.round(b.battery), charging: b.charging ?? undefined, appVersion: b.appVersion } });
  return json({ paired: true, type: d.type, assignedTableId: d.assignedTableId });
});
