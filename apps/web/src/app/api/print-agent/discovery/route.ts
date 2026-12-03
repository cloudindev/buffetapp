import { z } from "zod";
import { prisma } from "@/server/db";
import { handler, json } from "@/server/http";
import { requireAgent } from "@/server/print-agent-auth";
import { publishMany } from "@/server/realtime";

const body = z.object({
  printers: z.array(z.object({ host: z.string().max(100), port: z.number().int().min(1).max(65535), name: z.string().max(120).optional(), source: z.enum(["scan", "mdns"]) })).max(256),
});

export const POST = handler(async (req: Request) => {
  const agent = await requireAgent(req);
  const b = body.parse(await req.json());
  await prisma.printAgent.update({ where: { id: agent.id }, data: { discovered: { at: new Date().toISOString(), printers: b.printers } } });
  await publishMany([[`restaurant:${agent.restaurantId}`, { type: "device.updated", deviceId: agent.id }]]);
  return json({ ok: true });
});
