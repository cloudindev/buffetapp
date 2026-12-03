"use server";
import { z } from "zod";
import { cookies } from "next/headers";
import { prisma } from "@/server/db";
import { run } from "@/server/action";
import { AppError, STAFF_COOKIE, cookieOpts, getDevice, getOrgCtx, getStaffCtx } from "@/server/context";
import { randomToken, sha256 } from "@/server/crypto";
import { clearFailures, isLocked, registerFailure } from "@/server/redis";
import { clientIp } from "@/server/request";
import { pinLookup, verifyPin } from "@/server/pin";
import { now } from "@/server/clock";
import { audit } from "@/server/audit";
import { staffCan, type StaffPermission } from "@/lib/permissions";

/**
 * Staff PIN login on a paired device (or, for managers testing from the browser, a backoffice
 * session + ?r=restaurantId). 5 wrong PINs per device/IP → 5 min lockout.
 */
export async function staffLogin(input: { pin: string; restaurantId?: string; require?: StaffPermission }) {
  return run(async () => {
    const pin = z.string().regex(/^\d{4,6}$/, "PIN de 4 a 6 cifras").parse(input.pin);
    const device = await getDevice();
    let restaurantId = device?.restaurantId ?? null;
    if (!restaurantId && input.restaurantId) {
      const o = await getOrgCtx();
      if (o?.ctx.restaurantIds.includes(input.restaurantId)) restaurantId = input.restaurantId;
    }
    if (!restaurantId) throw new AppError("Este dispositivo no está emparejado", "DEVICE_NOT_PAIRED", 401);
    const who = device ? `dev:${device.id}` : `ip:${(await clientIp()) ?? "?"}`;
    const lockKey = `staffpin:${restaurantId}:${who}`;
    const locked = await isLocked(lockKey);
    if (locked > 0) throw new AppError(`Demasiados intentos. Espera ${Math.ceil(locked / 60)} min.`, "LOCKED", 429);
    const staff = await prisma.staffMember.findUnique({ where: { restaurantId_pinLookup: { restaurantId, pinLookup: pinLookup(restaurantId, pin) } } });
    if (!staff || !staff.active || !(await verifyPin(staff.pinHash, pin))) {
      const f = await registerFailure(lockKey, 5, 300, 300);
      throw new AppError(f.locked ? "Demasiados intentos. Espera 5 min." : `PIN incorrecto (${f.remaining} intentos)`, "BAD_PIN", 401);
    }
    if (input.require && !staffCan(staff.role, input.require, staff.canDiscount)) {
      throw new AppError("Tu rol no tiene acceso a esta pantalla", "FORBIDDEN", 403);
    }
    await clearFailures(lockKey);
    const token = randomToken();
    const t = await now();
    await prisma.staffSession.create({ data: { tokenHash: sha256(token), staffId: staff.id, restaurantId, deviceId: device?.id ?? null, createdAt: t, lastActiveAt: t } });
    (await cookies()).set(STAFF_COOKIE, token, cookieOpts(60 * 60 * 12));
    const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId }, select: { organizationId: true } });
    await audit({ organizationId: r.organizationId, actor: { type: "staff", id: staff.id, name: staff.name, role: staff.role } }, { action: "staff.login", entity: "StaffMember", entityId: staff.id, restaurantId, data: { device: device?.name ?? "navegador" } });
    return { id: staff.id, name: staff.name, role: staff.role };
  });
}

export async function staffLogout() {
  const jar = await cookies();
  const token = jar.get(STAFF_COOKIE)?.value;
  if (token) await prisma.staffSession.updateMany({ where: { tokenHash: sha256(token), endedAt: null }, data: { endedAt: await now() } });
  jar.delete(STAFF_COOKIE);
}

/** Lightweight ping so the client knows if the PIN session is still alive (inactivity). */
export async function staffPing() {
  const s = await getStaffCtx();
  return s ? { id: s.staff.id, name: s.staff.name, role: s.staff.role } : null;
}
