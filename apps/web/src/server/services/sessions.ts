import "server-only";
import { prisma, type Tx } from "../db";
import { acquireLock } from "../redis";
import { now } from "../clock";
import { randomPin, sha256, randomToken } from "../crypto";
import { audit } from "../audit";
import { publishMany } from "../realtime";
import { AppError } from "../context";
import type { TenantCtx } from "../tenant";
import { resolveMenuPrice, type PriceRuleInput } from "@/domain/pricing";
import { computeBill } from "@/domain/bill";
import { roundStatus, type PastOrder } from "@/domain/rules";
import { countsForLimit, quotaApplies } from "@/domain/menu";
import { parseSettings } from "@/lib/settings";
import { getCatalogRaw, buildMenuConfig } from "./catalog";
import type { Channel, RealtimeEvent } from "@/realtime/events";

export const ACTIVE_STATUSES = ["OPEN", "BILL_REQUESTED"] as const;

async function holidaysOf(restaurantId: string) {
  const hs = await prisma.holiday.findMany({ where: { restaurantId }, select: { date: true } });
  return hs.map((h) => h.date);
}

/** Price options for opening a table now (the waiter sees the applicable rule pre-selected). */
export async function menuOptionsAt(restaurantId: string, at?: Date) {
  const t = at ?? (await now());
  const [restaurant, menus, holidays] = await Promise.all([
    prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId } }),
    prisma.buffetMenu.findMany({ where: { restaurantId, active: true }, include: { priceRules: true }, orderBy: { sortOrder: "asc" } }),
    holidaysOf(restaurantId),
  ]);
  return menus.map((m) => {
    const rule = resolveMenuPrice({ priceRules: m.priceRules as PriceRuleInput[] }, { timezone: restaurant.timezone, holidays }, t);
    return {
      id: m.id,
      name: m.name,
      type: m.type,
      color: m.color,
      description: m.description,
      currentRule: rule ? { id: rule.id, label: rule.label, adultPrice: rule.adultPrice, childPrice: rule.childPrice, infantPrice: rule.infantPrice } : null,
      rules: m.priceRules.map((r) => ({ id: r.id, label: r.label, adultPrice: r.adultPrice, childPrice: r.childPrice, infantPrice: r.infantPrice })),
    };
  });
}

function sessionChannels(s: { id: string; restaurantId: string }): Channel[] {
  return [`session:${s.id}`, `restaurant:${s.restaurantId}`];
}

/** Rotates the join PIN if older than the configured period. Returns the current PIN. */
export async function ensureFreshPin(sessionId: string): Promise<{ pin: string; rotatedAt: Date; rotationMinutes: number }> {
  const s = await prisma.tableSession.findUniqueOrThrow({ where: { id: sessionId }, include: { restaurant: { select: { settings: true } } } });
  const minutes = parseSettings(s.restaurant.settings).pinRotationMinutes;
  const t = await now();
  if (s.status !== "OPEN" || t.getTime() - s.joinPinRotatedAt.getTime() < minutes * 60_000) {
    return { pin: s.joinPin, rotatedAt: s.joinPinRotatedAt, rotationMinutes: minutes };
  }
  const release = await acquireLock(`pin:${sessionId}`, 5000);
  if (!release) {
    const again = await prisma.tableSession.findUniqueOrThrow({ where: { id: sessionId } });
    return { pin: again.joinPin, rotatedAt: again.joinPinRotatedAt, rotationMinutes: minutes };
  }
  try {
    let pin = randomPin(4);
    while (pin === s.joinPin) pin = randomPin(4);
    const updated = await prisma.tableSession.update({ where: { id: sessionId }, data: { joinPin: pin, joinPinRotatedAt: t } });
    await publishMany([[`session:${sessionId}`, { type: "pin.rotated", sessionId }]]);
    return { pin: updated.joinPin, rotatedAt: updated.joinPinRotatedAt, rotationMinutes: minutes };
  } finally {
    await release();
  }
}

export type OpenSessionInput = {
  tableId: string;
  menuId: string;
  adults: number;
  children: number;
  infants: number;
  priceRuleId?: string | null;
  notes?: string | null;
  /** Kiosk device to assign (ROAMING tablet opening the table on itself) */
  assignDeviceId?: string | null;
};

export async function openSession(ctx: TenantCtx & { actor: { type: "staff" | "user" } & TenantCtx["actor"] }, input: OpenSessionInput) {
  const restaurantId = ctx.restaurantIds[0];
  if (input.adults + input.children + input.infants <= 0) throw new AppError("Indica al menos un comensal", "NO_GUESTS");
  if (input.adults < 0 || input.children < 0 || input.infants < 0 || input.adults + input.children + input.infants > 60) {
    throw new AppError("Número de comensales no válido", "BAD_GUESTS");
  }
  const release = await acquireLock(`table:${input.tableId}`, 10_000);
  if (!release) throw new AppError("La mesa se está abriendo desde otro dispositivo", "BUSY", 409);
  try {
    const t = await now();
    const table = await prisma.table.findFirst({ where: { id: input.tableId, restaurantId, active: true } });
    if (!table) throw new AppError("Mesa no encontrada", "NOT_FOUND", 404);
    const existing = await prisma.tableSession.findFirst({ where: { tableId: table.id, status: { in: [...ACTIVE_STATUSES] } } });
    if (existing) throw new AppError(`La mesa ${table.code} ya está abierta`, "ALREADY_OPEN", 409);
    const restaurant = await prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId } });
    const menu = await prisma.buffetMenu.findFirst({ where: { id: input.menuId, restaurantId, active: true }, include: { priceRules: true } });
    if (!menu) throw new AppError("Menú no disponible", "MENU_NOT_FOUND", 404);
    let rule = input.priceRuleId ? menu.priceRules.find((r) => r.id === input.priceRuleId) ?? null : null;
    if (!rule) {
      rule = resolveMenuPrice({ priceRules: menu.priceRules as PriceRuleInput[] }, { timezone: restaurant.timezone, holidays: await holidaysOf(restaurantId) }, t) as typeof rule;
    }
    if (!rule) throw new AppError(`El menú ${menu.name} no tiene tarifa a esta hora. Elige una tarifa manualmente.`, "NO_PRICE_RULE");
    const settings = parseSettings(restaurant.settings);
    const staffId = ctx.actor.type === "staff" ? ctx.actor.id : null;

    const session = await prisma.$transaction(async (tx) => {
      const s = await tx.tableSession.create({
        data: {
          restaurantId,
          tableId: table.id,
          menuId: menu.id,
          priceRuleId: rule!.id,
          adults: input.adults,
          children: input.children,
          infants: input.infants,
          adultPriceSnapshot: rule!.adultPrice,
          childPriceSnapshot: rule!.childPrice,
          infantPriceSnapshot: rule!.infantPrice,
          menuNameSnapshot: menu.name,
          priceLabelSnapshot: rule!.label,
          vatRateSnapshot: restaurant.vatRate,
          joinPin: randomPin(4),
          joinPinRotatedAt: t,
          openedAt: t,
          openedByStaffId: staffId,
          notes: input.notes ?? null,
          maxDevices: input.adults + input.children + input.infants + settings.maxExtraDevices,
        },
      });
      if (input.assignDeviceId) {
        await tx.device.update({ where: { id: input.assignDeviceId }, data: { assignedTableId: table.id } });
      }
      await audit(
        ctx,
        {
          action: "session.open",
          entity: "TableSession",
          entityId: s.id,
          restaurantId,
          sessionId: s.id,
          data: { table: table.code, adults: s.adults, children: s.children, infants: s.infants, menu: menu.name, priceLabel: rule!.label, adultPrice: rule!.adultPrice, childPrice: rule!.childPrice },
        },
        tx,
      );
      return s;
    });

    const kiosks = await prisma.device.findMany({ where: { restaurantId, type: "KIOSK", assignedTableId: table.id, revokedAt: null } });
    await publishMany([
      [`restaurant:${restaurantId}`, { type: "session.opened", sessionId: session.id, tableId: table.id, tableCode: table.code }],
      [`restaurant:${restaurantId}`, { type: "table.updated", tableId: table.id, sessionId: session.id, status: "OPEN" }],
      ...kiosks.map((k) => [`device:${k.id}`, { type: "kiosk.assigned", sessionId: session.id, tableId: table.id }] as [Channel, RealtimeEvent]),
    ]);
    return { session, table, kiosks };
  } finally {
    await release();
  }
}

export async function getActiveSessionForTable(tableId: string) {
  return prisma.tableSession.findFirst({ where: { tableId, status: { in: [...ACTIVE_STATUSES] } }, orderBy: { openedAt: "desc" } });
}

async function loadSessionForStaff(ctx: TenantCtx, sessionId: string) {
  const s = await prisma.tableSession.findFirst({ where: { id: sessionId, restaurantId: { in: ctx.restaurantIds } }, include: { table: true } });
  if (!s) throw new AppError("Sesión no encontrada", "NOT_FOUND", 404);
  return s;
}

export async function updateGuests(ctx: TenantCtx, sessionId: string, g: { adults: number; children: number; infants: number }) {
  const s = await loadSessionForStaff(ctx, sessionId);
  if (s.status !== "OPEN" && s.status !== "BILL_REQUESTED") throw new AppError("La mesa ya está cerrada", "CLOSED");
  if (g.adults + g.children + g.infants <= 0) throw new AppError("Indica al menos un comensal", "NO_GUESTS");
  const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: s.restaurantId } });
  await prisma.$transaction(async (tx) => {
    await tx.tableSession.update({
      where: { id: s.id },
      data: { ...g, maxDevices: g.adults + g.children + g.infants + parseSettings(r.settings).maxExtraDevices },
    });
    await audit(ctx, { action: "session.update_guests", entity: "TableSession", entityId: s.id, restaurantId: s.restaurantId, sessionId: s.id, data: { from: { adults: s.adults, children: s.children, infants: s.infants }, to: g } }, tx);
  });
  await publishMany(sessionChannels(s).map((c) => [c, { type: "session.updated", sessionId: s.id }]));
}

export async function changeMenu(ctx: TenantCtx, sessionId: string, menuId: string, priceRuleId?: string | null) {
  const s = await loadSessionForStaff(ctx, sessionId);
  if (s.status !== "OPEN") throw new AppError("Solo se puede cambiar el menú con la mesa abierta", "CLOSED");
  const menu = await prisma.buffetMenu.findFirst({ where: { id: menuId, restaurantId: s.restaurantId, active: true }, include: { priceRules: true } });
  if (!menu) throw new AppError("Menú no disponible", "MENU_NOT_FOUND");
  const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: s.restaurantId } });
  // Price of the new menu is resolved at the ORIGINAL opening time (price frozen at opening).
  let rule = priceRuleId ? menu.priceRules.find((x) => x.id === priceRuleId) ?? null : null;
  if (!rule) rule = resolveMenuPrice({ priceRules: menu.priceRules as PriceRuleInput[] }, { timezone: r.timezone, holidays: await holidaysOf(r.id) }, s.openedAt) as typeof rule;
  if (!rule) rule = resolveMenuPrice({ priceRules: menu.priceRules as PriceRuleInput[] }, { timezone: r.timezone, holidays: await holidaysOf(r.id) }, await now()) as typeof rule;
  if (!rule) throw new AppError("Ese menú no tiene tarifa aplicable; elige una tarifa", "NO_PRICE_RULE");
  await prisma.$transaction(async (tx) => {
    await tx.tableSession.update({
      where: { id: s.id },
      data: { menuId: menu.id, priceRuleId: rule!.id, adultPriceSnapshot: rule!.adultPrice, childPriceSnapshot: rule!.childPrice, infantPriceSnapshot: rule!.infantPrice, menuNameSnapshot: menu.name, priceLabelSnapshot: rule!.label },
    });
    await audit(ctx, { action: "session.change_menu", entity: "TableSession", entityId: s.id, restaurantId: s.restaurantId, sessionId: s.id, data: { from: s.menuNameSnapshot, to: menu.name, priceLabel: rule!.label } }, tx);
  });
  await publishMany(sessionChannels(s).map((c) => [c, { type: "session.updated", sessionId: s.id }]));
}

/** Moves the session to another free table (kiosks follow). */
export async function moveTable(ctx: TenantCtx, sessionId: string, toTableId: string) {
  const s = await loadSessionForStaff(ctx, sessionId);
  const to = await prisma.table.findFirst({ where: { id: toTableId, restaurantId: s.restaurantId, active: true } });
  if (!to) throw new AppError("Mesa destino no encontrada", "NOT_FOUND");
  if (await getActiveSessionForTable(to.id)) throw new AppError(`La mesa ${to.code} está ocupada. Usa «Unir mesas».`, "BUSY");
  await prisma.$transaction(async (tx) => {
    await tx.tableSession.update({ where: { id: s.id }, data: { tableId: to.id } });
    await audit(ctx, { action: "session.move_table", entity: "TableSession", entityId: s.id, restaurantId: s.restaurantId, sessionId: s.id, data: { from: s.table.code, to: to.code } }, tx);
  });
  const [oldK, newK] = await Promise.all([
    prisma.device.findMany({ where: { assignedTableId: s.tableId, type: "KIOSK", revokedAt: null } }),
    prisma.device.findMany({ where: { assignedTableId: to.id, type: "KIOSK", revokedAt: null } }),
  ]);
  await publishMany([
    [`restaurant:${s.restaurantId}`, { type: "table.updated", tableId: s.tableId, sessionId: null, status: null }],
    [`restaurant:${s.restaurantId}`, { type: "table.updated", tableId: to.id, sessionId: s.id, status: s.status }],
    [`session:${s.id}`, { type: "session.updated", sessionId: s.id }],
    ...oldK.map((k) => [`device:${k.id}`, { type: "kiosk.assigned", sessionId: null, tableId: s.tableId }] as [Channel, RealtimeEvent]),
    ...newK.map((k) => [`device:${k.id}`, { type: "kiosk.assigned", sessionId: s.id, tableId: to.id }] as [Channel, RealtimeEvent]),
  ]);
}

/**
 * Merges another table's session INTO this one: guests are added, orders/charges/devices move over,
 * and the other session is closed as CANCELLED (merged).
 */
export async function mergeTables(ctx: TenantCtx, intoSessionId: string, otherTableId: string) {
  const into = await loadSessionForStaff(ctx, intoSessionId);
  const otherTable = await prisma.table.findFirst({ where: { id: otherTableId, restaurantId: into.restaurantId } });
  if (!otherTable) throw new AppError("Mesa no encontrada", "NOT_FOUND");
  const other = await getActiveSessionForTable(otherTable.id);
  const t = await now();
  await prisma.$transaction(async (tx) => {
    if (other && other.id !== into.id) {
      await tx.tableSession.update({
        where: { id: into.id },
        data: {
          adults: into.adults + other.adults,
          children: into.children + other.children,
          infants: into.infants + other.infants,
          maxDevices: into.maxDevices + other.maxDevices,
          mergedTableIds: { push: otherTable.id },
        },
      });
      // Re-number other session's orders after ours to keep unique (sessionId, roundNumber)
      const maxRound = (await tx.order.aggregate({ where: { sessionId: into.id }, _max: { roundNumber: true } }))._max.roundNumber ?? 0;
      const otherOrders = await tx.order.findMany({ where: { sessionId: other.id }, orderBy: { roundNumber: "asc" } });
      for (const [i, o] of otherOrders.entries()) await tx.order.update({ where: { id: o.id }, data: { sessionId: into.id, roundNumber: maxRound + i + 1 } });
      await tx.extraCharge.updateMany({ where: { sessionId: other.id }, data: { sessionId: into.id } });
      await tx.discount.updateMany({ where: { sessionId: other.id }, data: { sessionId: into.id } });
      await tx.sessionDevice.updateMany({ where: { sessionId: other.id }, data: { sessionId: into.id } });
      await tx.cartItem.updateMany({ where: { sessionId: other.id }, data: { sessionId: into.id } });
      await tx.tableSession.update({ where: { id: other.id }, data: { status: "CANCELLED", closedAt: t, notes: `Unida a ${into.table.code}` } });
    } else {
      await tx.tableSession.update({ where: { id: into.id }, data: { mergedTableIds: { push: otherTable.id } } });
    }
    await audit(ctx, { action: "session.merge_table", entity: "TableSession", entityId: into.id, restaurantId: into.restaurantId, sessionId: into.id, data: { into: into.table.code, merged: otherTable.code, hadSession: !!other } }, tx);
  });
  await publishMany([
    [`restaurant:${into.restaurantId}`, { type: "table.updated", tableId: otherTable.id, sessionId: into.id, status: "MERGED" }],
    [`session:${into.id}`, { type: "session.updated", sessionId: into.id }],
    ...(other ? ([[`session:${other.id}`, { type: "session.updated", sessionId: into.id }]] as [Channel, RealtimeEvent][]) : []),
  ]);
}

/** Guest/kiosk or staff requests the bill: no more rounds; cashier and waiter are notified. */
export async function requestBill(ctx: TenantCtx, sessionId: string) {
  const s = await prisma.tableSession.findFirst({ where: { id: sessionId, restaurantId: { in: ctx.restaurantIds } }, include: { table: true } });
  if (!s) throw new AppError("Sesión no encontrada", "NOT_FOUND");
  if (s.status === "BILL_REQUESTED") return s;
  if (s.status !== "OPEN") throw new AppError("La mesa ya está cerrada", "CLOSED");
  const t = await now();
  await prisma.$transaction(async (tx) => {
    await tx.tableSession.update({ where: { id: s.id }, data: { status: "BILL_REQUESTED", billRequestedAt: t } });
    await tx.cartItem.deleteMany({ where: { sessionId: s.id } });
    await tx.waiterCall.create({ data: { restaurantId: s.restaurantId, sessionId: s.id, reason: "BILL" } });
    await audit(ctx, { action: "session.request_bill", entity: "TableSession", entityId: s.id, restaurantId: s.restaurantId, sessionId: s.id }, tx);
  });
  await publishMany([
    [`restaurant:${s.restaurantId}`, { type: "bill.requested", sessionId: s.id, tableId: s.tableId, tableCode: s.table.code }],
    [`restaurant:${s.restaurantId}`, { type: "table.updated", tableId: s.tableId, sessionId: s.id, status: "BILL_REQUESTED" }],
    [`session:${s.id}`, { type: "session.ended", sessionId: s.id, reason: "BILL_REQUESTED" }],
  ]);
  return s;
}

export async function getBillForSession(sessionId: string) {
  const s = await prisma.tableSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: { orders: { include: { items: true } }, extraCharges: true, discounts: true, payments: true },
  });
  const bill = computeBill({
    session: s,
    items: s.orders.flatMap((o) => (o.status === "CANCELLED" ? [] : o.items)),
    extras: s.extraCharges,
    discounts: s.discounts,
    payments: s.payments,
  });
  return { session: s, bill };
}

/** Revokes every participant device and frees the kiosk(s). */
async function endParticipation(tx: Tx, sessionId: string, t: Date) {
  await tx.sessionDevice.updateMany({ where: { sessionId, revokedAt: null }, data: { revokedAt: t } });
  await tx.cartItem.deleteMany({ where: { sessionId } });
}

async function afterClose(s: { id: string; restaurantId: string; tableId: string; table: { code: string } }, reason: "PAID" | "CANCELLED") {
  const kiosks = await prisma.device.findMany({ where: { assignedTableId: s.tableId, type: "KIOSK", revokedAt: null } });
  // ROAMING kiosks go back to the waiter: unassign them
  const roaming = kiosks.filter((k) => k.mode === "ROAMING").map((k) => k.id);
  if (roaming.length) await prisma.device.updateMany({ where: { id: { in: roaming } }, data: { assignedTableId: null } });
  await prisma.waiterCall.updateMany({ where: { sessionId: s.id, status: { not: "RESOLVED" } }, data: { status: "RESOLVED", resolvedAt: await now() } });
  await publishMany([
    [`session:${s.id}`, { type: "session.ended", sessionId: s.id, reason }],
    [`restaurant:${s.restaurantId}`, { type: "session.closed", sessionId: s.id, tableId: s.tableId, tableCode: s.table.code, reason }],
    [`restaurant:${s.restaurantId}`, { type: "table.updated", tableId: s.tableId, sessionId: null, status: null }],
    ...kiosks.map((k) => [`device:${k.id}`, { type: "kiosk.assigned", sessionId: null, tableId: k.mode === "ROAMING" ? null : s.tableId }] as [Channel, RealtimeEvent]),
  ]);
}

export async function paySession(ctx: TenantCtx, sessionId: string, input: { method: "CASH" | "CARD" | "OTHER"; amount?: number }) {
  const release = await acquireLock(`pay:${sessionId}`, 10_000);
  if (!release) throw new AppError("El cobro ya se está procesando", "BUSY", 409);
  try {
    const s = await loadSessionForStaff(ctx, sessionId);
    if (s.status === "PAID") throw new AppError("Esta mesa ya está cobrada", "ALREADY_PAID");
    if (s.status === "CANCELLED") throw new AppError("Esta mesa está anulada", "CANCELLED");
    const { bill } = await getBillForSession(s.id);
    const t = await now();
    const amount = input.amount ?? bill.due;
    await prisma.$transaction(async (tx) => {
      if (amount > 0) await tx.payment.create({ data: { sessionId: s.id, amount, method: input.method, staffId: ctx.actor.type === "staff" ? ctx.actor.id : null, paidAt: t } });
      await tx.tableSession.update({ where: { id: s.id }, data: { status: "PAID", closedAt: t, closedByStaffId: ctx.actor.type === "staff" ? ctx.actor.id : null } });
      await endParticipation(tx, s.id, t);
      await audit(ctx, { action: "session.pay", entity: "TableSession", entityId: s.id, restaurantId: s.restaurantId, sessionId: s.id, data: { method: input.method, amount, total: bill.total, table: s.table.code } }, tx);
    });
    await afterClose(s, "PAID");
    const { refreshDailyStats } = await import("./stats");
    await refreshDailyStats(s.restaurantId, s.openedAt).catch((e) => console.error("[stats]", e));
    const { notifyPos } = await import("./pos");
    notifyPos(s.id).catch((e) => console.error("[pos]", e));
    return { bill: { ...bill, paid: bill.paid + amount, due: Math.max(0, bill.due - amount) } };
  } finally {
    await release();
  }
}

export async function cancelSession(ctx: TenantCtx, sessionId: string, reason: string) {
  const s = await loadSessionForStaff(ctx, sessionId);
  if (s.status === "PAID" || s.status === "CANCELLED") throw new AppError("La mesa ya está cerrada", "CLOSED");
  const t = await now();
  await prisma.$transaction(async (tx) => {
    await tx.tableSession.update({ where: { id: s.id }, data: { status: "CANCELLED", closedAt: t, notes: reason } });
    await endParticipation(tx, s.id, t);
    await audit(ctx, { action: "session.cancel", entity: "TableSession", entityId: s.id, restaurantId: s.restaurantId, sessionId: s.id, data: { reason } }, tx);
  });
  await afterClose(s, "CANCELLED");
}

/** Reopens a session that requested the bill (guests want more). */
export async function reopenSession(ctx: TenantCtx, sessionId: string) {
  const s = await loadSessionForStaff(ctx, sessionId);
  if (s.status !== "BILL_REQUESTED") throw new AppError("Solo se puede reabrir una mesa que ha pedido la cuenta", "BAD_STATE");
  await prisma.$transaction(async (tx) => {
    await tx.tableSession.update({ where: { id: s.id }, data: { status: "OPEN", billRequestedAt: null } });
    await tx.waiterCall.updateMany({ where: { sessionId: s.id, reason: "BILL", status: { not: "RESOLVED" } }, data: { status: "RESOLVED", resolvedAt: new Date() } });
    await audit(ctx, { action: "session.reopen", entity: "TableSession", entityId: s.id, restaurantId: s.restaurantId, sessionId: s.id }, tx);
  });
  await publishMany([
    [`session:${s.id}`, { type: "session.updated", sessionId: s.id }],
    [`restaurant:${s.restaurantId}`, { type: "table.updated", tableId: s.tableId, sessionId: s.id, status: "OPEN" }],
  ]);
}

export async function kickDevice(ctx: TenantCtx, sessionId: string, sessionDeviceId: string) {
  const s = await loadSessionForStaff(ctx, sessionId);
  const d = await prisma.sessionDevice.findFirst({ where: { id: sessionDeviceId, sessionId: s.id } });
  if (!d) throw new AppError("Dispositivo no encontrado", "NOT_FOUND");
  await prisma.$transaction(async (tx) => {
    await tx.sessionDevice.update({ where: { id: d.id }, data: { revokedAt: await now() } });
    await tx.cartItem.deleteMany({ where: { sessionId: s.id, addedByDeviceId: d.id } });
    await audit(ctx, { action: "device.kick", entity: "SessionDevice", entityId: d.id, restaurantId: s.restaurantId, sessionId: s.id, data: { nickname: d.nickname, kind: d.kind } }, tx);
  });
  await publishMany([
    [`session:${s.id}`, { type: "device.revoked", sessionDeviceId: d.id }],
    [`session:${s.id}`, { type: "cart.updated", sessionId: s.id }],
  ]);
}

// ───────────────────────────── Participants ─────────────────────────────

const EMOJIS = ["🦊", "🐼", "🐙", "🦉", "🐯", "🐬", "🦄", "🐝", "🐸", "🦁", "🐧", "🐨"];

/** Creates a guest SessionDevice and returns its raw token (stored as httpOnly cookie). */
export async function createGuestDevice(
  sessionId: string,
  via: "QR_PIN" | "NFC_SUN" | "CODE_PIN" | "STAFF",
  meta: { ipHash: string | null; userAgent: string | null },
) {
  return prisma.$transaction(async (tx) => {
    const s = await tx.tableSession.findUniqueOrThrow({ where: { id: sessionId } });
    if (s.status !== "OPEN") throw new AppError("La mesa no admite nuevos dispositivos", "CLOSED");
    const active = await tx.sessionDevice.count({ where: { sessionId, revokedAt: null, kind: "GUEST" } });
    if (active >= s.maxDevices) throw new AppError("Esta mesa ya tiene el máximo de dispositivos conectados. Pide ayuda al camarero.", "MAX_DEVICES", 429);
    const token = randomToken();
    const n = await tx.sessionDevice.count({ where: { sessionId } });
    const sd = await tx.sessionDevice.create({
      data: { sessionId, kind: "GUEST", tokenHash: sha256(token), joinedVia: via, emoji: EMOJIS[n % EMOJIS.length], nickname: `Comensal ${n + 1}`, ipHash: meta.ipHash, userAgent: meta.userAgent?.slice(0, 300) ?? null },
    });
    return { token, sessionDevice: sd };
  });
}

/** The kiosk participates through its paired device; we lazily create its SessionDevice. */
export async function kioskParticipant(deviceId: string, sessionId: string) {
  const tokenHash = sha256(`kiosk:${deviceId}:${sessionId}`);
  const existing = await prisma.sessionDevice.findUnique({ where: { tokenHash } });
  if (existing) return existing;
  try {
    return await prisma.sessionDevice.create({ data: { sessionId, kind: "KIOSK", tokenHash, deviceId, joinedVia: "KIOSK", emoji: "📱", nickname: "Tablet" } });
  } catch {
    return prisma.sessionDevice.findUniqueOrThrow({ where: { tokenHash } });
  }
}

// ───────────────────────────── State for UIs ─────────────────────────────

export function toPastOrders(orders: { roundNumber: number; status: string; sentAt: Date; servedAt: Date | null; items: { productId: string; qty: number; countsAsDishes: number; categoryId: string | null; categoryKind: "FOOD" | "DRINK" | "DESSERT"; status: string }[] }[]): PastOrder[] {
  return orders.map((o) => ({
    roundNumber: o.roundNumber,
    status: o.status as PastOrder["status"],
    sentAt: o.sentAt,
    servedAt: o.servedAt,
    items: o.items.map((i) => ({ productId: i.productId, qty: i.qty, countsAsDishes: i.countsAsDishes, categoryId: i.categoryId, categoryKind: i.categoryKind, status: i.status as PastOrder["items"][number]["status"] })),
  }));
}

/** Full state of a table session, as needed by kiosk / guest / staff UIs. */
export async function sessionState(sessionId: string, opts: { includePin?: boolean; viewerDeviceId?: string | null } = {}) {
  const s = await prisma.tableSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: {
      table: true,
      restaurant: true,
      menu: true,
      openedBy: { select: { id: true, name: true } },
      cartItems: { include: { addedBy: true }, orderBy: { createdAt: "asc" } },
      orders: { include: { items: true }, orderBy: { roundNumber: "asc" } },
      devices: { where: { revokedAt: null }, orderBy: { joinedAt: "asc" } },
      extraCharges: true,
      discounts: true,
      payments: true,
    },
  });
  const t = await now();
  const raw = await getCatalogRaw(s.restaurantId);
  const menu = buildMenuConfig(raw, s.menuId);
  const pastOrders = toPastOrders(s.orders);
  const catById = new Map(raw.categories.map((c) => [c.id, c]));
  const prodById = new Map(raw.products.map((p) => [p.id, p]));
  let cartDishes = 0;
  for (const c of s.cartItems) {
    const p = prodById.get(c.productId);
    if (!p) continue;
    const kind = catById.get(p.categoryId)?.kind ?? "FOOD";
    if (countsForLimit(menu, { categoryId: p.categoryId, categoryKind: kind })) cartDishes += c.qty * p.countsAsDishes;
  }
  const quotaInCart: Record<string, number> = {};
  for (const q of menu.rules.quotas) {
    quotaInCart[q.key] = s.cartItems.reduce((sum, c) => {
      const p = prodById.get(c.productId);
      if (!p) return sum;
      return sum + (quotaApplies(q, { categoryId: p.categoryId, categoryKind: catById.get(p.categoryId)?.kind ?? "FOOD" }) ? c.qty : 0);
    }, 0);
  }
  const status = roundStatus(s, menu, pastOrders, t, cartDishes, quotaInCart);
  const bill = computeBill({ session: s, items: s.orders.flatMap((o) => (o.status === "CANCELLED" ? [] : o.items)), extras: s.extraCharges, discounts: s.discounts, payments: s.payments });
  let pin: { pin: string; rotatedAt: string; rotationMinutes: number } | null = null;
  if (opts.includePin && s.status === "OPEN") {
    const p = await ensureFreshPin(s.id);
    pin = { pin: p.pin, rotatedAt: p.rotatedAt.toISOString(), rotationMinutes: p.rotationMinutes };
  }
  const settings = parseSettings(s.restaurant.settings);
  return {
    serverTime: t.toISOString(),
    session: {
      id: s.id,
      status: s.status,
      tableId: s.tableId,
      tableCode: s.table.code,
      menuId: s.menuId,
      menuName: s.menuNameSnapshot,
      menuType: s.menu.type,
      priceLabel: s.priceLabelSnapshot,
      adults: s.adults,
      children: s.children,
      infants: s.infants,
      adultPrice: s.adultPriceSnapshot,
      childPrice: s.childPriceSnapshot,
      infantPrice: s.infantPriceSnapshot,
      openedAt: s.openedAt.toISOString(),
      openedBy: s.openedBy?.name ?? null,
      maxDevices: s.maxDevices,
      notes: s.notes,
    },
    restaurant: { id: s.restaurant.id, name: s.restaurant.name, slug: s.restaurant.slug, logoUrl: s.restaurant.logoUrl, brandColor: s.restaurant.brandColor, currency: s.restaurant.currency, timezone: s.restaurant.timezone, orderByNumber: settings.orderByNumber, dishNotes: settings.dishNotes },
    rules: {
      maxDishesPerPersonPerRound: menu.rules.maxDishesPerPersonPerRound,
      roundIntervalMinutes: menu.rules.roundIntervalMinutes,
      intervalStartsOn: menu.rules.intervalStartsOn,
      drinksCountForLimit: menu.rules.drinksCountForLimit,
      wastePolicyText: menu.rules.wastePolicyText,
      maxRounds: menu.rules.maxRounds,
      type: menu.type,
    },
    round: {
      ...status,
      nextRoundAt: status.nextRoundAt?.toISOString() ?? null,
    },
    cart: s.cartItems.map((c) => ({
      id: c.id,
      productId: c.productId,
      qty: c.qty,
      note: c.note,
      addedBy: c.addedBy ? { id: c.addedBy.id, nickname: c.addedBy.nickname, emoji: c.addedBy.emoji, kind: c.addedBy.kind } : null,
      mine: !!opts.viewerDeviceId && c.addedByDeviceId === opts.viewerDeviceId,
    })),
    orders: s.orders.map((o) => ({
      id: o.id,
      roundNumber: o.roundNumber,
      status: o.status,
      shortCode: o.shortCode,
      sentAt: o.sentAt.toISOString(),
      servedAt: o.servedAt?.toISOString() ?? null,
      byStaff: !!o.sentByStaffId,
      items: o.items.map((i) => ({ id: i.id, productId: i.productId, number: i.productNumber, name: i.productName, qty: i.qty, note: i.note, status: i.status, priceMode: i.priceMode, unitPrice: i.unitPrice })),
    })),
    devices: s.devices.map((d) => ({ id: d.id, kind: d.kind, nickname: d.nickname, emoji: d.emoji, joinedVia: d.joinedVia, joinedAt: d.joinedAt.toISOString() })),
    bill,
    pin,
  };
}

export type SessionState = Awaited<ReturnType<typeof sessionState>>;
