"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { now } from "@/server/clock";
import { publishMany } from "@/server/realtime";
import { createPairingCode, pairQrSvg, pairUrl, pairingCodeStatus } from "@/server/services/pairing-codes";
import type { TenantDb } from "@/server/tenant";
import { getAdminT, type AdminT } from "@/i18n/admin";

const deviceType = z.enum(["KIOSK", "STAFF", "KDS", "CASHIER"]);
const mode = z.enum(["FIXED", "ROAMING"]);
const optId = z.string().trim().nullable().optional().transform((v) => v || null);

/** Validates table / station ids against the tenant and normalises them per device type. */
async function placement(t: AdminT, rdb: TenantDb, type: z.infer<typeof deviceType>, m: z.infer<typeof mode>, tableId: string | null, stationId: string | null) {
  const assignedTableId = type === "KIOSK" && m === "FIXED" ? tableId : null;
  const kdsStationId = type === "KDS" ? stationId : null;
  if (type === "KIOSK" && m === "FIXED" && !assignedTableId) throw new AppError(t("errors.tableRequired"), "TABLE_REQUIRED");
  if (assignedTableId && !(await rdb.table.findFirst({ where: { id: assignedTableId }, select: { id: true } }))) throw new AppError(t("errors.tableNotFound"), "NOT_FOUND");
  if (kdsStationId && !(await rdb.kdsStation.findFirst({ where: { id: kdsStationId }, select: { id: true } }))) throw new AppError(t("errors.stationNotFound"), "NOT_FOUND");
  return { mode: type === "KIOSK" ? m : ("FIXED" as const), assignedTableId, kdsStationId };
}

const makePairInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string(),
    deviceType,
    deviceName: z.string().trim().min(1, t("errors.nameRequiredDevice")).max(60),
    mode: mode.default("FIXED"),
    assignedTableId: optId,
    kdsStationId: optId,
  });

export async function createDevicePairing(input: z.input<ReturnType<typeof makePairInput>>) {
  return run(async () => {
    const t = await getAdminT("devices");
    const d = makePairInput(t).parse(input);
    const r = await restaurantAction(d.restaurantId);
    const p = await placement(t, r.rdb, d.deviceType, d.mode, d.assignedTableId, d.kdsStationId);
    const pc = await createPairingCode(r.rdb, { restaurantId: d.restaurantId, target: "DEVICE", deviceType: d.deviceType, deviceName: d.deviceName, ...p });
    revalidatePath(`/app/${r.restaurant.slug}/devices`);
    return { id: pc.id, code: pc.code, expiresAt: pc.expiresAt.toISOString(), url: pairUrl(pc.code), qrSvg: await pairQrSvg(pc.code) };
  });
}

export async function getPairingStatus(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    return pairingCodeStatus(r.rdb, id);
  });
}

export async function cancelPairing(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const res = await r.rdb.pairingCode.deleteMany({ where: { id, usedAt: null } });
    if (res.count === 0) throw new AppError((await getAdminT("devices"))("errors.codeUsed"), "NOT_FOUND");
    revalidatePath(`/app/${r.restaurant.slug}/devices`);
    revalidatePath(`/app/${r.restaurant.slug}/printing`);
  });
}

const makeUpdateInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string(),
    id: z.string(),
    name: z.string().trim().min(1, t("errors.nameRequired")).max(60),
    mode: mode.default("FIXED"),
    assignedTableId: optId,
    kdsStationId: optId,
  });

export async function updateDevice(input: z.input<ReturnType<typeof makeUpdateInput>>) {
  return run(async () => {
    const t = await getAdminT("devices");
    const d = makeUpdateInput(t).parse(input);
    const r = await restaurantAction(d.restaurantId);
    const dev = await r.rdb.device.findFirstOrThrow({ where: { id: d.id, revokedAt: null } });
    const p = await placement(t, r.rdb, dev.type, d.mode, d.assignedTableId, d.kdsStationId);
    // A roaming kiosk keeps whatever table the waiter handed it to.
    const assignedTableId = dev.type === "KIOSK" && p.mode === "ROAMING" ? (dev.mode === "ROAMING" ? dev.assignedTableId : null) : p.assignedTableId;
    await r.rdb.device.update({ where: { id: dev.id }, data: { name: d.name, mode: p.mode, assignedTableId, kdsStationId: p.kdsStationId } });

    const events: Parameters<typeof publishMany>[0] = [[`restaurant:${d.restaurantId}`, { type: "device.updated", deviceId: dev.id }]];
    if (dev.type === "KIOSK" && assignedTableId !== dev.assignedTableId) {
      const s = assignedTableId ? await r.rdb.tableSession.findFirst({ where: { tableId: assignedTableId, status: { in: ["OPEN", "BILL_REQUESTED"] } }, select: { id: true } }) : null;
      events.push([`device:${dev.id}`, { type: "kiosk.assigned", sessionId: s?.id ?? null, tableId: assignedTableId }]);
    }
    await publishMany(events);
    revalidatePath(`/app/${r.restaurant.slug}/devices`);
  });
}

export async function revokeDevice(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const dev = await r.rdb.device.findFirstOrThrow({ where: { id } });
    if (dev.revokedAt) return { name: dev.name };
    await r.rdb.device.update({ where: { id }, data: { revokedAt: await now() } });
    await publishMany([
      [`device:${id}`, { type: "device.revoke" }],
      [`restaurant:${restaurantId}`, { type: "device.updated", deviceId: id }],
    ]);
    await audit(r.rctx, { action: "device.revoke", entity: "Device", entityId: id, restaurantId, data: { name: dev.name, type: dev.type } });
    revalidatePath(`/app/${r.restaurant.slug}/devices`);
    return { name: dev.name };
  });
}
