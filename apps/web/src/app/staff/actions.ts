"use server";
import { z } from "zod";
import { prisma } from "@/server/db";
import { run } from "@/server/action";
import { AppError, requireStaff } from "@/server/context";
import { now } from "@/server/clock";
import {
  ACTIVE_STATUSES,
  cancelSession,
  changeMenu,
  kickDevice,
  menuOptionsAt,
  mergeTables,
  moveTable,
  openSession,
  reopenSession,
  requestBill,
  sessionState,
  updateGuests,
} from "@/server/services/sessions";
import { resolveWaiterCall, setItemsStatus, staffAddItems } from "@/server/services/orders";
import { getGuestCatalog } from "@/server/services/catalog";
import { resolveSunTap } from "@/server/services/nfc";

const id = z.string().min(1).max(64);
const guests = z.object({ adults: z.number().int().min(0).max(60), children: z.number().int().min(0).max(60), infants: z.number().int().min(0).max(60) });

/** Floor plan with live table states for the waiter tablet. */
export async function staffFloor() {
  return run(async () => {
    const s = await requireStaff();
    const rid = s.restaurant.id;
    const t = await now();
    const [zones, tables, sessions, calls, kiosks] = await Promise.all([
      prisma.zone.findMany({ where: { restaurantId: rid }, orderBy: { sortOrder: "asc" } }),
      prisma.table.findMany({ where: { restaurantId: rid, active: true }, orderBy: [{ prefix: "asc" }, { number: "asc" }] }),
      prisma.tableSession.findMany({
        where: { restaurantId: rid, status: { in: [...ACTIVE_STATUSES] } },
        include: { orders: { select: { sentAt: true, status: true, items: { select: { status: true, qty: true } } }, orderBy: { sentAt: "desc" } }, _count: { select: { devices: { where: { revokedAt: null } } } } },
      }),
      prisma.waiterCall.findMany({ where: { restaurantId: rid, status: "PENDING" }, include: { session: { include: { table: true } } }, orderBy: { createdAt: "asc" } }),
      prisma.device.findMany({ where: { restaurantId: rid, type: "KIOSK", revokedAt: null }, select: { id: true, name: true, mode: true, assignedTableId: true, lastSeenAt: true, battery: true } }),
    ]);
    const byTable = new Map<string, (typeof sessions)[number]>();
    for (const se of sessions) {
      byTable.set(se.tableId, se);
      for (const m of se.mergedTableIds) byTable.set(m, se);
    }
    return {
      serverTime: t.toISOString(),
      zones: zones.map((z) => ({ id: z.id, name: z.name })),
      tables: tables.map((tb) => {
        const se = byTable.get(tb.id);
        const pendingItems = se?.orders.flatMap((o) => o.items).filter((i) => i.status === "PENDING" || i.status === "PREPARING").reduce((a, i) => a + i.qty, 0) ?? 0;
        const readyItems = se?.orders.flatMap((o) => o.items).filter((i) => i.status === "READY").reduce((a, i) => a + i.qty, 0) ?? 0;
        return {
          id: tb.id,
          code: tb.code,
          zoneId: tb.zoneId,
          seats: tb.seats,
          shape: tb.shape,
          posX: tb.posX,
          posY: tb.posY,
          session: se
            ? {
                id: se.id,
                status: se.status,
                merged: se.tableId !== tb.id,
                hostTableId: se.tableId,
                guests: se.adults + se.children + se.infants,
                menuName: se.menuNameSnapshot,
                openedAt: se.openedAt.toISOString(),
                lastRoundAt: se.orders[0]?.sentAt.toISOString() ?? null,
                rounds: se.orders.length,
                devices: se._count.devices,
                pendingItems,
                readyItems,
              }
            : null,
          calls: calls.filter((c) => c.session.tableId === tb.id).map((c) => c.reason),
          kiosks: kiosks.filter((k) => k.assignedTableId === tb.id).map((k) => ({ id: k.id, name: k.name, mode: k.mode })),
        };
      }),
      calls: calls.map((c) => ({ id: c.id, reason: c.reason, message: c.message, tableCode: c.session.table.code, tableId: c.session.tableId, sessionId: c.sessionId, createdAt: c.createdAt.toISOString() })),
      roamingKiosks: kiosks.filter((k) => k.mode === "ROAMING").map((k) => ({ id: k.id, name: k.name, assignedTableId: k.assignedTableId, battery: k.battery, online: !!k.lastSeenAt && t.getTime() - k.lastSeenAt.getTime() < 3 * 60_000 })),
    };
  });
}

export type StaffFloor = Extract<Awaited<ReturnType<typeof staffFloor>>, { ok: true }>["data"];

export async function staffMenuOptions() {
  return run(async () => {
    const s = await requireStaff("tables.open");
    return menuOptionsAt(s.restaurant.id);
  });
}

export async function staffOpenTable(input: { tableId: string; menuId: string; adults: number; children: number; infants: number; priceRuleId?: string | null; notes?: string | null; assignDeviceId?: string | null }) {
  return run(async () => {
    const d = z.object({ tableId: id, menuId: id, priceRuleId: id.nullable().optional(), notes: z.string().max(200).nullable().optional(), assignDeviceId: id.nullable().optional() }).and(guests).parse(input);
    const s = await requireStaff("tables.open");
    if (d.assignDeviceId) {
      const k = await prisma.device.findFirst({ where: { id: d.assignDeviceId, restaurantId: s.restaurant.id, type: "KIOSK", revokedAt: null } });
      if (!k) throw new AppError("Tablet no encontrada", "NOT_FOUND");
    }
    const { session } = await openSession(s.ctx as never, d);
    return { sessionId: session.id };
  });
}

/** Resolves a scanned QR (…/t/{qrToken}) or an NFC tap URL to a table of this restaurant. */
export async function staffResolveTag(input: { text: string }) {
  return run(async () => {
    const s = await requireStaff();
    const text = z.string().max(500).parse(input.text).trim();
    let url: URL | null = null;
    try {
      url = new URL(text);
    } catch {
      url = null;
    }
    const path = url?.pathname ?? text;
    const qr = path.match(/\/t\/([A-Za-z0-9_-]{16,64})/);
    if (qr) {
      const tb = await prisma.table.findFirst({ where: { qrToken: qr[1], restaurantId: s.restaurant.id } });
      if (!tb) throw new AppError("Ese QR no es de una mesa de este restaurante", "NOT_FOUND");
      return { tableId: tb.id, code: tb.code };
    }
    const nfc = path.match(/\/n\/([a-z0-9-]+)/);
    if (nfc && url) {
      const r = await resolveSunTap(nfc[1], url.searchParams.get("picc_data") ?? "", url.searchParams.get("cmac") ?? "");
      if (!r.ok || r.table.restaurantId !== s.restaurant.id) throw new AppError("Etiqueta NFC no reconocida", "NOT_FOUND");
      return { tableId: r.table.id, code: r.table.code };
    }
    const code = await prisma.table.findFirst({ where: { restaurantId: s.restaurant.id, code: { equals: text, mode: "insensitive" } } });
    if (code) return { tableId: code.id, code: code.code };
    throw new AppError("No se reconoce la mesa", "NOT_FOUND");
  });
}

async function ownSession(sessionId: string, restaurantId: string) {
  const se = await prisma.tableSession.findFirst({ where: { id: sessionId, restaurantId }, select: { id: true } });
  if (!se) throw new AppError("Mesa no encontrada", "NOT_FOUND");
}

export async function staffSession(input: { sessionId: string }) {
  return run(async () => {
    const s = await requireStaff();
    const sessionId = id.parse(input.sessionId);
    await ownSession(sessionId, s.restaurant.id);
    const [state, calls, menus] = await Promise.all([
      sessionState(sessionId, { includePin: true }),
      prisma.waiterCall.findMany({ where: { sessionId, status: "PENDING" }, orderBy: { createdAt: "asc" } }),
      menuOptionsAt(s.restaurant.id),
    ]);
    return { state, calls: calls.map((c) => ({ id: c.id, reason: c.reason, message: c.message, createdAt: c.createdAt.toISOString() })), menus };
  });
}

export async function staffCatalog(input: { menuId: string }) {
  return run(async () => {
    const s = await requireStaff("tables.manage");
    return getGuestCatalog(s.restaurant.id, id.parse(input.menuId), "es");
  });
}

const sessionAction = z.discriminatedUnion("op", [
  z.object({ op: z.literal("guests"), adults: z.number().int(), children: z.number().int(), infants: z.number().int() }),
  z.object({ op: z.literal("menu"), menuId: id, priceRuleId: id.nullable().optional() }),
  z.object({ op: z.literal("move"), tableId: id }),
  z.object({ op: z.literal("merge"), tableId: id }),
  z.object({ op: z.literal("bill") }),
  z.object({ op: z.literal("reopen") }),
  z.object({ op: z.literal("cancel"), reason: z.string().trim().min(3, "Indica el motivo").max(200) }),
  z.object({ op: z.literal("kick"), sessionDeviceId: id }),
  z.object({ op: z.literal("addItems"), items: z.array(z.object({ productId: id, qty: z.number().int().min(1).max(99), note: z.string().max(140).nullable().optional() })).min(1).max(60) }),
  z.object({ op: z.literal("items"), itemIds: z.array(id).min(1).max(200), status: z.enum(["SERVED", "CANCELLED", "READY"]) }),
  z.object({ op: z.literal("resolveCall"), callId: id }),
]);

export async function staffSessionAction(sessionId: string, input: z.input<typeof sessionAction>) {
  return run(async () => {
    const a = sessionAction.parse(input);
    const perm = a.op === "resolveCall" ? "calls" : "tables.manage";
    const s = await requireStaff(perm);
    id.parse(sessionId);
    await ownSession(sessionId, s.restaurant.id);
    switch (a.op) {
      case "guests":
        guests.parse(a);
        return updateGuests(s.ctx, sessionId, a);
      case "menu":
        return changeMenu(s.ctx, sessionId, a.menuId, a.priceRuleId);
      case "move":
        return moveTable(s.ctx, sessionId, a.tableId);
      case "merge":
        return mergeTables(s.ctx, sessionId, a.tableId);
      case "bill":
        await requestBill(s.ctx, sessionId);
        return;
      case "reopen":
        return reopenSession(s.ctx, sessionId);
      case "cancel":
        return cancelSession(s.ctx, sessionId, a.reason);
      case "kick":
        return kickDevice(s.ctx, sessionId, a.sessionDeviceId);
      case "addItems":
        await staffAddItems(s.ctx, sessionId, a.items);
        return;
      case "items": {
        const owned = await prisma.orderItem.count({ where: { id: { in: a.itemIds }, order: { sessionId } } });
        if (owned !== a.itemIds.length) throw new AppError("Platos no encontrados", "NOT_FOUND");
        return setItemsStatus(s.ctx, a.itemIds, a.status);
      }
      case "resolveCall":
        return resolveWaiterCall(s.ctx, a.callId);
    }
  });
}

/** Resolve a waiter call from the floor notifications list (any session of this restaurant). */
export async function staffResolveCall(input: { callId: string }) {
  return run(async () => {
    const s = await requireStaff("calls");
    await resolveWaiterCall(s.ctx, id.parse(input.callId));
  });
}

/** Assigns/unassigns a ROAMING kiosk tablet to a table that is already open. */
export async function staffAssignKiosk(input: { deviceId: string; tableId: string | null }) {
  return run(async () => {
    const s = await requireStaff("tables.manage");
    const d = z.object({ deviceId: id, tableId: id.nullable() }).parse(input);
    const k = await prisma.device.findFirst({ where: { id: d.deviceId, restaurantId: s.restaurant.id, type: "KIOSK", revokedAt: null } });
    if (!k) throw new AppError("Tablet no encontrada", "NOT_FOUND");
    let sessionId: string | null = null;
    if (d.tableId) {
      const tb = await prisma.table.findFirst({ where: { id: d.tableId, restaurantId: s.restaurant.id } });
      if (!tb) throw new AppError("Mesa no encontrada", "NOT_FOUND");
      sessionId = (await prisma.tableSession.findFirst({ where: { tableId: tb.id, status: { in: [...ACTIVE_STATUSES] } } }))?.id ?? null;
    }
    await prisma.device.update({ where: { id: k.id }, data: { assignedTableId: d.tableId } });
    const { publishMany } = await import("@/server/realtime");
    const { audit } = await import("@/server/audit");
    await audit(s.ctx, { action: "device.assign", entity: "Device", entityId: k.id, restaurantId: s.restaurant.id, sessionId, data: { device: k.name, tableId: d.tableId } });
    await publishMany([
      [`device:${k.id}`, { type: "kiosk.assigned", sessionId, tableId: d.tableId }],
      [`restaurant:${s.restaurant.id}`, { type: "device.updated", deviceId: k.id }],
    ]);
  });
}
