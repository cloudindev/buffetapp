import { z } from "zod";
import { prisma } from "@/server/db";
import { handler, json } from "@/server/http";
import { randomToken, sha256 } from "@/server/crypto";
import { rateLimit } from "@/server/redis";
import { ipFromHeaders } from "@/server/request";
import { AppError } from "@/server/context";
import { now } from "@/server/clock";
import { audit } from "@/server/audit";

const body = z.object({
  code: z.string().trim().toUpperCase().length(6),
  name: z.string().trim().min(1).max(80),
  version: z.string().max(40).optional(),
  hostInfo: z.record(z.string(), z.unknown()).optional(),
});

export const POST = handler(async (req: Request) => {
  const ip = ipFromHeaders(req.headers) ?? "unknown";
  const rl = await rateLimit(`agent-pair:${ip}`, 10, 600);
  if (!rl.allowed) throw new AppError("Demasiados intentos, espera unos minutos", "RATE_LIMITED", 429);
  const b = body.parse(await req.json());
  const t = await now();
  const pc = await prisma.pairingCode.findUnique({ where: { code: b.code }, include: { restaurant: true } });
  if (!pc || pc.target !== "PRINT_AGENT" || pc.usedAt || pc.expiresAt < t) throw new AppError("Código no válido o caducado", "INVALID_CODE", 404);
  const token = randomToken();
  const agent = await prisma.$transaction(async (tx) => {
    const claimed = await tx.pairingCode.updateMany({ where: { id: pc.id, usedAt: null }, data: { usedAt: t } });
    if (claimed.count !== 1) throw new AppError("Código ya usado", "INVALID_CODE", 409);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const a = await tx.printAgent.create({ data: { restaurantId: pc.restaurantId, name: pc.deviceName || b.name, tokenHash: sha256(token), version: b.version, hostInfo: b.hostInfo as any, lastSeenAt: t } });
    // The agent adopts agent-connected printers that have no agent yet.
    await tx.printer.updateMany({ where: { restaurantId: pc.restaurantId, printAgentId: null, connection: { in: ["AGENT_NETWORK", "AGENT_USB"] } }, data: { printAgentId: a.id } });
    return a;
  });
  await audit({ organizationId: pc.restaurant.organizationId, actor: { type: "system", id: "system", name: `Print Agent ${agent.name}` } }, { action: "device.pair", entity: "PrintAgent", entityId: agent.id, restaurantId: pc.restaurantId, data: { name: agent.name, host: b.hostInfo?.hostname } });
  return json({ agentId: agent.id, token, restaurantName: pc.restaurant.name });
});
