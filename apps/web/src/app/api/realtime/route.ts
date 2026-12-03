import { prisma } from "@/server/db";
import { sseResponse } from "@/server/realtime";
import { getDevice, getGuest, getOrgCtx, getStaffCtx } from "@/server/context";
import { json } from "@/server/http";
import { now } from "@/server/clock";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * SSE endpoint. `?ch=restaurant:ID&ch=session:ID…` — every channel is authorized against
 * the caller identity (paired device, staff PIN session, backoffice user or guest cookie).
 * Clients reconnect automatically and refetch full state on (re)connect.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const channels = [...new Set(url.searchParams.getAll("ch"))].slice(0, 8);
  if (!channels.length) return json({ error: "No channels" }, 400);

  const [device, staff, org, guest] = await Promise.all([getDevice(), getStaffCtx({ touch: false }), getOrgCtx(), getGuest()]);
  const restaurantIds = new Set<string>([
    ...(device ? [device.restaurantId] : []),
    ...(staff ? [staff.restaurant.id] : []),
    ...(org ? org.ctx.restaurantIds : []),
  ]);

  for (const ch of channels) {
    const [kind, id, sub] = ch.split(":");
    let ok = false;
    if (kind === "restaurant" || kind === "kds") ok = restaurantIds.has(id) && (kind !== "kds" || !!sub);
    else if (kind === "device") ok = device?.id === id;
    else if (kind === "menu") ok = restaurantIds.has(id) || (!!guest && !guest.revokedAt && guest.session.restaurantId === id);
    else if (kind === "session") {
      if (guest && guest.sessionId === id && !guest.revokedAt) ok = true;
      else {
        const s = await prisma.tableSession.findUnique({ where: { id }, select: { restaurantId: true, tableId: true } });
        if (s) {
          if (restaurantIds.has(s.restaurantId) && (!device || device.type !== "KIOSK" || device.assignedTableId === s.tableId)) ok = true;
          // revoked guests may still listen to their (ended) session to see "thank you"
          if (guest && guest.sessionId === id) ok = true;
        }
      }
    }
    if (!ok) return json({ error: `Forbidden channel ${ch}` }, 403);
  }

  if (device) {
    now()
      .then((t) => prisma.device.update({ where: { id: device.id }, data: { lastSeenAt: t } }))
      .catch(() => {});
  }
  return sseResponse(channels, req);
}
