"use server";
import { z } from "zod";
import { cookies } from "next/headers";
import { prisma } from "@/server/db";
import { run } from "@/server/action";
import { AppError, DEVICE_COOKIE, cookieOpts } from "@/server/context";
import { randomToken, sha256 } from "@/server/crypto";
import { rateLimit } from "@/server/redis";
import { clientIp } from "@/server/request";
import { now } from "@/server/clock";
import { audit } from "@/server/audit";
import { publishMany } from "@/server/realtime";

const TARGET: Record<string, string> = { KIOSK: "/kiosk", STAFF: "/staff", KDS: "/kds", CASHIER: "/cashier" };

/** Pairs this browser as a device using a 6-character code generated in the backoffice. */
export async function pairDevice(input: { code: string; appVersion?: string }) {
  return run(async () => {
    const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6}$/, "El código tiene 6 caracteres").parse(input.code);
    const ip = (await clientIp()) ?? "unknown";
    const rl = await rateLimit(`pair:${ip}`, 10, 600, 600);
    if (!rl.allowed) throw new AppError(`Demasiados intentos. Espera ${Math.ceil(rl.retryAfterSec / 60)} min.`, "RATE_LIMITED", 429);
    const t = await now();
    const pc = await prisma.pairingCode.findUnique({ where: { code }, include: { restaurant: true } });
    if (!pc || pc.target !== "DEVICE" || !pc.deviceType || pc.usedAt || pc.expiresAt < t) throw new AppError("Código no válido o caducado. Genera uno nuevo en el panel.", "INVALID_CODE");
    const token = randomToken();
    const device = await prisma.$transaction(async (tx) => {
      // Long-lived seed codes (demo) can be reused; normal codes are single-use.
      const reusable = pc.expiresAt.getTime() - pc.createdAt.getTime() > 7 * 86400_000;
      if (!reusable) {
        const claimed = await tx.pairingCode.updateMany({ where: { id: pc.id, usedAt: null }, data: { usedAt: t } });
        if (claimed.count !== 1) throw new AppError("Código ya usado", "INVALID_CODE");
      }
      return tx.device.create({
        data: {
          restaurantId: pc.restaurantId,
          type: pc.deviceType!,
          name: pc.deviceName,
          tokenHash: sha256(token),
          mode: pc.mode,
          assignedTableId: pc.assignedTableId,
          kdsStationId: pc.kdsStationId,
          appVersion: input.appVersion?.slice(0, 40) ?? null,
          lastSeenAt: t,
        },
      });
    });
    (await cookies()).set(DEVICE_COOKIE, token, cookieOpts(60 * 60 * 24 * 365 * 5));
    await audit({ organizationId: pc.restaurant.organizationId, actor: { type: "device", id: device.id, name: device.name } }, { action: "device.pair", entity: "Device", entityId: device.id, restaurantId: pc.restaurantId, data: { type: device.type, name: device.name } });
    await publishMany([[`restaurant:${pc.restaurantId}`, { type: "device.updated", deviceId: device.id }]]);
    return { redirect: TARGET[device.type], name: device.name, restaurant: pc.restaurant.name };
  });
}

export async function unpairThisDevice() {
  (await cookies()).delete(DEVICE_COOKIE);
}
