import "server-only";
import { cookies } from "next/headers";
import { prisma } from "../db";
import { AppError, GUEST_COOKIE, cookieOpts } from "../context";
import { clearFailures, isLocked, registerFailure } from "../redis";
import { hashIp } from "../crypto";
import { clientIp, userAgent } from "../request";
import { audit } from "../audit";
import { publishMany } from "../realtime";
import { createGuestDevice, ensureFreshPin, getActiveSessionForTable } from "./sessions";

/** PIN brute-force limits: per IP+table (5 → 5 min) and per table overall (20 → 5 min). See DECISIONS #12. */
export const JOIN_LIMITS = { perIp: 5, perTable: 20, windowSec: 600, lockSec: 300 };

export type GeoSignal = { lat: number; lng: number; accuracy: number } | null;

function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371e3;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Optional per-restaurant signals: public IP allow-list and GPS geofence (signal, not a sole barrier). */
async function checkSignals(restaurant: { allowedPublicIps: string[]; geoFenceEnabled: boolean; geoFenceRadiusM: number; lat: number | null; lng: number | null }, ip: string | null, geo: GeoSignal) {
  if (restaurant.allowedPublicIps.length && (!ip || !restaurant.allowedPublicIps.includes(ip))) {
    throw new AppError("Conéctate al wifi del restaurante para unirte a la mesa.", "IP_NOT_ALLOWED", 403);
  }
  if (restaurant.geoFenceEnabled && restaurant.lat != null && restaurant.lng != null && geo) {
    // Indoor GPS is imprecise: tolerate the reported accuracy on top of the radius.
    const d = distanceM({ lat: restaurant.lat, lng: restaurant.lng }, geo);
    if (d > restaurant.geoFenceRadiusM + Math.min(geo.accuracy, 500)) {
      throw new AppError("Parece que no estás en el restaurante. Pide ayuda al camarero.", "GEOFENCE", 403);
    }
  }
}

async function setGuestCookie(token: string) {
  (await cookies()).set(GUEST_COOKIE, token, cookieOpts(60 * 60 * 12));
}

/** Joins a table session with its rotating 4-digit PIN (QR or manual code entry). */
export async function joinWithPin(tableId: string, pin: string, via: "QR_PIN" | "CODE_PIN", geo: GeoSignal) {
  const table = await prisma.table.findUnique({ where: { id: tableId }, include: { restaurant: { include: { organization: true } } } });
  if (!table || !table.active) throw new AppError("Mesa no encontrada", "NOT_FOUND", 404);
  const ip = await clientIp();
  const ipHash = hashIp(ip) ?? "unknown";
  const keyIp = `join:${table.id}:${ipHash}`;
  const keyTable = `join:${table.id}`;
  const [l1, l2] = await Promise.all([isLocked(keyIp), isLocked(keyTable)]);
  if (l1 || l2) throw new AppError(`Demasiados intentos. Espera ${Math.ceil(Math.max(l1, l2) / 60)} min o pide ayuda al camarero.`, "LOCKED", 429, { minutes: Math.ceil(Math.max(l1, l2) / 60) });
  const session = await getActiveSessionForTable(table.id);
  if (!session || session.status !== "OPEN") throw new AppError(`Mesa ${table.code} · Aún no está abierta. Un camarero la abrirá en breve.`, "NOT_OPEN", 409, { table: table.code });
  await checkSignals(table.restaurant, ip, geo);
  const current = await ensureFreshPin(session.id);
  const ctx = { organizationId: table.restaurant.organizationId, actor: { type: "guest" as const, id: ipHash, name: "Comensal" } };
  if (!/^\d{4}$/.test(pin) || pin !== current.pin) {
    const [a] = await Promise.all([registerFailure(keyIp, JOIN_LIMITS.perIp, JOIN_LIMITS.windowSec, JOIN_LIMITS.lockSec), registerFailure(keyTable, JOIN_LIMITS.perTable, JOIN_LIMITS.windowSec, JOIN_LIMITS.lockSec)]);
    await audit(ctx, { action: "device.join_failed", entity: "TableSession", entityId: session.id, restaurantId: table.restaurantId, sessionId: session.id, data: { via, table: table.code, ipHash } });
    throw new AppError(a.locked ? "Demasiados intentos. Espera 5 minutos o pide ayuda al camarero." : `PIN incorrecto. Te quedan ${a.remaining} intentos.`, a.locked ? "LOCKED" : "BAD_PIN", a.locked ? 429 : 401, a.locked ? { minutes: 5 } : { remaining: a.remaining });
  }
  await clearFailures(keyIp);
  return finishJoin(session.id, table, via, ipHash, ctx);
}

async function finishJoin(sessionId: string, table: { id: string; code: string; restaurantId: string }, via: "QR_PIN" | "CODE_PIN" | "NFC_SUN", ipHash: string, ctx: { organizationId: string; actor: { type: "guest"; id: string; name: string } }) {
  const { token, sessionDevice } = await createGuestDevice(sessionId, via, { ipHash, userAgent: await userAgent() });
  await setGuestCookie(token);
  await audit({ ...ctx, actor: { ...ctx.actor, id: sessionDevice.id, name: sessionDevice.nickname ?? "Comensal" } }, { action: "device.join", entity: "SessionDevice", entityId: sessionDevice.id, restaurantId: table.restaurantId, sessionId, data: { via, table: table.code } });
  await publishMany([[`session:${sessionId}`, { type: "session.updated", sessionId }]]);
  return { sessionId };
}

/** NFC SUN tap already proved physical presence: no PIN. */
export async function joinWithNfc(table: { id: string; code: string; restaurantId: string }, geo: GeoSignal) {
  const t = await prisma.table.findUniqueOrThrow({ where: { id: table.id }, include: { restaurant: true } });
  const session = await getActiveSessionForTable(table.id);
  if (!session || session.status !== "OPEN") throw new AppError(`Mesa ${table.code} · Aún no está abierta. Un camarero la abrirá en breve.`, "NOT_OPEN", 409, { table: table.code });
  const ip = await clientIp();
  await checkSignals(t.restaurant, ip, geo);
  const ipHash = hashIp(ip) ?? "unknown";
  return finishJoin(session.id, table, "NFC_SUN", ipHash, { organizationId: t.restaurant.organizationId, actor: { type: "guest", id: ipHash, name: "Comensal" } });
}
