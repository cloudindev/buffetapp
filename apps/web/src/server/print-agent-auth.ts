import "server-only";
import { prisma } from "./db";
import { sha256 } from "./crypto";
import { bearer } from "./http";
import { AppError } from "./context";

export async function requireAgent(req: Request) {
  const token = bearer(req);
  if (!token) throw new AppError("Missing token", "UNAUTHORIZED", 401);
  const agent = await prisma.printAgent.findUnique({ where: { tokenHash: sha256(token) }, include: { restaurant: { select: { name: true } } } });
  if (!agent || agent.revokedAt) throw new AppError("Agente no válido: vuelve a emparejar", "UNAUTHORIZED", 401);
  return agent;
}
