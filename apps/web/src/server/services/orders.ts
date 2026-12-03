import "server-only";
import { prisma } from "../db";
import { acquireLock } from "../redis";
import { now } from "../clock";
import { audit } from "../audit";
import { publishMany } from "../realtime";
import { AppError } from "../context";
import type { TenantCtx } from "../tenant";
import { validateRound, roundErrorMessage, type RoundError } from "@/domain/rules";
import { resolveOffer } from "@/domain/menu";
import { getCatalogRaw, buildMenuConfig, liveProductInfo } from "./catalog";
import { toPastOrders } from "./sessions";
import { enqueueOrder, shortCode } from "./printing";
import type { Channel, RealtimeEvent } from "@/realtime/events";

export class RoundRejected extends AppError {
  constructor(public errors: RoundError[]) {
    super(errors.map((e) => roundErrorMessage(e)).join(" "), "ROUND_REJECTED", 422);
  }
}

type Participant = { sessionDeviceId: string; sessionId: string; restaurantId: string; organizationId: string; actorName: string };

async function assertCartWritable(p: Participant) {
  const sd = await prisma.sessionDevice.findUnique({ where: { id: p.sessionDeviceId }, include: { session: true } });
  if (!sd || sd.sessionId !== p.sessionId) throw new AppError("Dispositivo no válido", "FORBIDDEN", 403);
  if (sd.revokedAt) throw new AppError("Este dispositivo ya no está conectado a la mesa", "DEVICE_REVOKED", 403);
  if (sd.session.status !== "OPEN") throw new AppError("La mesa no admite pedidos", "SESSION_NOT_OPEN", 409);
  return sd;
}

const cartChanged = (sessionId: string): [Channel, RealtimeEvent][] => [[`session:${sessionId}`, { type: "cart.updated", sessionId }]];

export async function addToCart(p: Participant, productId: string, qty: number, note?: string | null) {
  if (!Number.isInteger(qty) || qty < 1 || qty > 50) throw new AppError("Cantidad no válida", "BAD_QTY");
  const sd = await assertCartWritable(p);
  const product = await prisma.product.findFirst({ where: { id: productId, restaurantId: p.restaurantId }, include: { category: true } });
  if (!product) throw new AppError("Producto no encontrado", "NOT_FOUND", 404);
  const raw = await getCatalogRaw(p.restaurantId);
  const menu = buildMenuConfig(raw, sd.session.menuId);
  const info = (await liveProductInfo(p.restaurantId, [productId]))[productId];
  const offer = resolveOffer(menu, info);
  if (!offer.available) throw new AppError(offer.reason === "SOLD_OUT" ? `${info.name} está agotado` : `${info.name} no está disponible en este menú`, offer.reason, 409, { name: info.name });
  const cleanNote = note?.trim().slice(0, 140) || null;
  // Merge with an identical line from the same device
  const existing = await prisma.cartItem.findFirst({ where: { sessionId: p.sessionId, productId, addedByDeviceId: sd.id, note: cleanNote } });
  if (existing) await prisma.cartItem.update({ where: { id: existing.id }, data: { qty: Math.min(99, existing.qty + qty) } });
  else await prisma.cartItem.create({ data: { sessionId: p.sessionId, productId, qty, note: cleanNote, addedByDeviceId: sd.id } });
  await publishMany(cartChanged(p.sessionId));
}

export async function setCartQty(p: Participant, cartItemId: string, qty: number) {
  await assertCartWritable(p);
  const item = await prisma.cartItem.findFirst({ where: { id: cartItemId, sessionId: p.sessionId } });
  if (!item) return;
  if (qty <= 0) await prisma.cartItem.delete({ where: { id: item.id } });
  else await prisma.cartItem.update({ where: { id: item.id }, data: { qty: Math.min(99, qty) } });
  await publishMany(cartChanged(p.sessionId));
}

export async function setCartNote(p: Participant, cartItemId: string, note: string | null) {
  await assertCartWritable(p);
  await prisma.cartItem.updateMany({ where: { id: cartItemId, sessionId: p.sessionId }, data: { note: note?.trim().slice(0, 140) || null } });
  await publishMany(cartChanged(p.sessionId));
}

export async function clearCart(p: Participant) {
  await assertCartWritable(p);
  await prisma.cartItem.deleteMany({ where: { sessionId: p.sessionId } });
  await publishMany(cartChanged(p.sessionId));
}

/**
 * Sends the shared cart as a new round. Server is the source of truth: validation runs inside a
 * transaction while holding a per-session Redis lock (no double sends).
 */
export async function sendRound(p: Participant) {
  const release = await acquireLock(`round:${p.sessionId}`, 15_000);
  if (!release) throw new AppError("Ya se está enviando una ronda desde otro dispositivo", "ROUND_IN_PROGRESS", 409);
  try {
    const sd = await prisma.sessionDevice.findUnique({ where: { id: p.sessionDeviceId } });
    const t = await now();
    const result = await prisma.$transaction(async (tx) => {
      const session = await tx.tableSession.findUniqueOrThrow({ where: { id: p.sessionId }, include: { table: true } });
      const cart = await tx.cartItem.findMany({ where: { sessionId: session.id }, orderBy: { createdAt: "asc" } });
      const orders = await tx.order.findMany({ where: { sessionId: session.id }, include: { items: true } });
      const raw = await getCatalogRaw(session.restaurantId);
      const menu = buildMenuConfig(raw, session.menuId);
      const products = await liveProductInfo(session.restaurantId, [...new Set(cart.map((c) => c.productId))]);
      const v = validateRound({
        session,
        deviceRevoked: !sd || !!sd.revokedAt || sd.sessionId !== session.id,
        menu,
        products,
        orders: toPastOrders(orders),
        cart: cart.map((c) => ({ productId: c.productId, qty: c.qty, note: c.note })),
        now: t,
      });
      if (!v.ok) throw new RoundRejected(v.errors);
      const prodRows = await tx.product.findMany({ where: { id: { in: v.lines.map((l) => l.productId) } }, include: { category: true } });
      const prodById = new Map(prodRows.map((x) => [x.id, x]));
      const order = await tx.order.create({
        data: {
          sessionId: session.id,
          restaurantId: session.restaurantId,
          roundNumber: v.status.roundNumber,
          shortCode: "",
          sentAt: t,
          sentByDeviceId: p.sessionDeviceId,
          items: {
            create: v.lines.map((l) => {
              const pr = prodById.get(l.productId)!;
              return {
                productId: l.productId,
                productNumber: l.productNumber,
                productName: l.productName,
                qty: l.qty,
                unitPrice: l.unitPrice,
                priceMode: l.priceMode,
                countsAsDishes: l.countsAsDishes,
                categoryKind: l.categoryKind,
                categoryId: l.categoryId,
                note: l.note,
                kdsStationId: pr.kdsStationId ?? pr.category.kdsStationId ?? null,
              };
            }),
          },
        },
        include: { items: true },
      });
      await tx.order.update({ where: { id: order.id }, data: { shortCode: shortCode(order.id) } });
      await tx.cartItem.deleteMany({ where: { sessionId: session.id } });
      await audit(
        { organizationId: p.organizationId, actor: { type: "guest", id: p.sessionDeviceId, name: p.actorName } },
        { action: "round.sent", entity: "Order", entityId: order.id, restaurantId: session.restaurantId, sessionId: session.id, data: { round: order.roundNumber, dishes: v.status.dishesInCart, lines: v.lines.length } },
        tx,
      );
      return { order: { ...order, shortCode: shortCode(order.id) }, session, dishes: v.status.dishesInCart };
    });
    await publishRoundEvents(result.order.id);
    enqueueOrder(result.order.id).catch((e) => console.error("[print] enqueue failed", e));
    return result;
  } finally {
    await release();
  }
}

async function publishRoundEvents(orderId: string) {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, session: { include: { table: true } } } });
  const stations = new Set(order.items.map((i) => i.kdsStationId ?? "none"));
  const dishes = order.items.reduce((s, i) => s + i.qty, 0);
  await publishMany([
    [`session:${order.sessionId}`, { type: "order.updated", sessionId: order.sessionId, orderId: order.id }],
    [`session:${order.sessionId}`, { type: "cart.updated", sessionId: order.sessionId }],
    [`restaurant:${order.restaurantId}`, { type: "round.sent", sessionId: order.sessionId, orderId: order.id, tableCode: order.session.table.code, roundNumber: order.roundNumber, dishes }],
    [`kds:${order.restaurantId}:all`, { type: "kds.order", orderId: order.id, tableCode: order.session.table.code, roundNumber: order.roundNumber }],
    ...[...stations].map((st) => [`kds:${order.restaurantId}:${st}`, { type: "kds.order", orderId: order.id, tableCode: order.session.table.code, roundNumber: order.roundNumber }] as [Channel, RealtimeEvent]),
  ]);
}

/** Staff adds items (drinks, desserts or dishes) directly — bypasses round limits, not availability. */
export async function staffAddItems(ctx: TenantCtx, sessionId: string, items: { productId: string; qty: number; note?: string | null }[]) {
  const session = await prisma.tableSession.findFirst({ where: { id: sessionId, restaurantId: { in: ctx.restaurantIds } }, include: { table: true } });
  if (!session) throw new AppError("Sesión no encontrada", "NOT_FOUND");
  if (session.status === "PAID" || session.status === "CANCELLED") throw new AppError("La mesa está cerrada", "CLOSED");
  if (!items.length) throw new AppError("Añade al menos un producto", "EMPTY");
  const raw = await getCatalogRaw(session.restaurantId);
  const menu = buildMenuConfig(raw, session.menuId);
  const products = await liveProductInfo(session.restaurantId, items.map((i) => i.productId));
  const prodRows = await prisma.product.findMany({ where: { id: { in: items.map((i) => i.productId) } }, include: { category: true } });
  const prodById = new Map(prodRows.map((x) => [x.id, x]));
  const t = await now();
  const release = await acquireLock(`round:${sessionId}`, 15_000);
  if (!release) throw new AppError("Hay un envío en curso, inténtalo de nuevo", "BUSY", 409);
  try {
    const order = await prisma.$transaction(async (tx) => {
      const max = (await tx.order.aggregate({ where: { sessionId }, _max: { roundNumber: true } }))._max.roundNumber ?? 0;
      const lines = items.map((i) => {
        const info = products[i.productId];
        if (!info) throw new AppError("Producto no encontrado", "NOT_FOUND");
        const offer = resolveOffer(menu, info);
        if (!offer.available) {
          // Staff can always sell à la carte items even outside the menu
          if (info.aLaCartePrice == null || offer.reason === "SOLD_OUT") throw new AppError(`${info.name} no está disponible`, "NOT_AVAILABLE");
        }
        const priceMode = offer.available ? offer.priceMode : "A_LA_CARTE";
        const unitPrice = offer.available ? offer.unitPrice : info.aLaCartePrice!;
        const pr = prodById.get(i.productId)!;
        if (!Number.isInteger(i.qty) || i.qty < 1 || i.qty > 99) throw new AppError("Cantidad no válida", "BAD_QTY");
        return { productId: i.productId, productNumber: info.number, productName: info.name, qty: i.qty, unitPrice, priceMode, countsAsDishes: info.countsAsDishes, categoryKind: info.categoryKind, categoryId: info.categoryId, note: i.note?.trim() || null, kdsStationId: pr.kdsStationId ?? pr.category.kdsStationId ?? null };
      });
      const o = await tx.order.create({ data: { sessionId, restaurantId: session.restaurantId, roundNumber: max + 1, shortCode: "", sentAt: t, sentByStaffId: ctx.actor.type === "staff" ? ctx.actor.id : null, items: { create: lines } } });
      await tx.order.update({ where: { id: o.id }, data: { shortCode: shortCode(o.id) } });
      await audit(ctx, { action: "extra.add", entity: "Order", entityId: o.id, restaurantId: session.restaurantId, sessionId, data: { items: lines.map((l) => `${l.qty} × ${l.productName}`) } }, tx);
      return o;
    });
    await publishRoundEvents(order.id);
    enqueueOrder(order.id).catch((e) => console.error("[print]", e));
    return order;
  } finally {
    await release();
  }
}

const STATUS_ORDER = ["PENDING", "PREPARING", "READY", "SERVED"] as const;
type ItemStatus = (typeof STATUS_ORDER)[number] | "CANCELLED";

/** KDS / waiter item status transitions. Order status is derived from its items. */
export async function setItemsStatus(ctx: TenantCtx, itemIds: string[], status: ItemStatus) {
  if (!itemIds.length) return;
  const items = await prisma.orderItem.findMany({ where: { id: { in: itemIds }, order: { restaurantId: { in: ctx.restaurantIds } } }, include: { order: true } });
  if (!items.length) throw new AppError("Platos no encontrados", "NOT_FOUND");
  const t = await now();
  const orderIds = [...new Set(items.map((i) => i.orderId))];
  await prisma.$transaction(async (tx) => {
    for (const it of items) {
      if (it.status === "CANCELLED" || it.status === status) continue;
      const data: Record<string, unknown> = { status };
      if (status === "PREPARING") data.startedAt = it.startedAt ?? t;
      if (status === "READY") {
        data.readyAt = t;
        data.startedAt = it.startedAt ?? t;
      }
      if (status === "SERVED") {
        data.servedAt = t;
        data.readyAt = it.readyAt ?? t;
        data.startedAt = it.startedAt ?? t;
      }
      if (status === "CANCELLED") {
        data.cancelledAt = t;
        data.cancelledByStaffId = ctx.actor.type === "staff" ? ctx.actor.id : null;
      }
      await tx.orderItem.update({ where: { id: it.id }, data });
    }
    for (const orderId of orderIds) {
      const all = await tx.orderItem.findMany({ where: { orderId } });
      const live = all.filter((i) => i.status !== "CANCELLED");
      let os: "SENT" | "IN_PROGRESS" | "SERVED" | "CANCELLED" = "SENT";
      if (!live.length) os = "CANCELLED";
      else if (live.every((i) => i.status === "SERVED")) os = "SERVED";
      else if (live.some((i) => i.status !== "PENDING")) os = "IN_PROGRESS";
      const order = items.find((i) => i.orderId === orderId)!.order;
      await tx.order.update({ where: { id: orderId }, data: { status: os, servedAt: os === "SERVED" ? order.servedAt ?? t : null } });
    }
    if (status === "CANCELLED" || status === "SERVED") {
      const bySession = new Map<string, string[]>();
      for (const it of items) bySession.set(it.order.sessionId, [...(bySession.get(it.order.sessionId) ?? []), `${it.qty} × ${it.productName}`]);
      for (const [sessionId, names] of bySession) {
        await audit(ctx, { action: status === "CANCELLED" ? "order.item_cancel" : "order.served", entity: "OrderItem", restaurantId: items[0].order.restaurantId, sessionId, data: { items: names } }, tx);
      }
    }
  });
  const sessions = [...new Set(items.map((i) => i.order.sessionId))];
  const restaurantId = items[0].order.restaurantId;
  const stations = [...new Set(items.map((i) => i.kdsStationId ?? "none")), "all"];
  await publishMany([
    ...sessions.map((s) => [`session:${s}`, { type: "order.updated", sessionId: s, orderId: orderIds[0] }] as [Channel, RealtimeEvent]),
    ...stations.map((st) => [`kds:${restaurantId}:${st}`, { type: "kds.item", orderId: orderIds[0], itemIds, status }] as [Channel, RealtimeEvent]),
    [`restaurant:${restaurantId}`, { type: "table.updated", tableId: "", sessionId: sessions[0], status: null }],
  ]);
}

/** KDS board data: active orders (not fully served) with their items, optionally by station. */
export async function kdsBoard(restaurantId: string, stationId: string | null) {
  const orders = await prisma.order.findMany({
    where: {
      restaurantId,
      status: { in: ["SENT", "IN_PROGRESS"] },
      session: { status: { in: ["OPEN", "BILL_REQUESTED"] } },
      ...(stationId ? { items: { some: { kdsStationId: stationId } } } : {}),
    },
    include: { items: { orderBy: { productNumber: "asc" } }, session: { include: { table: true } } },
    orderBy: { sentAt: "asc" },
    take: 200,
  });
  return orders.map((o) => ({
    id: o.id,
    shortCode: o.shortCode,
    tableCode: o.session.table.code,
    roundNumber: o.roundNumber,
    sentAt: o.sentAt.toISOString(),
    status: o.status,
    byStaff: !!o.sentByStaffId,
    guests: o.session.adults + o.session.children + o.session.infants,
    items: o.items
      .filter((i) => !stationId || i.kdsStationId === stationId)
      .map((i) => ({ id: i.id, number: i.productNumber, name: i.productName, qty: i.qty, note: i.note, status: i.status, kind: i.categoryKind, stationId: i.kdsStationId })),
  }));
}

export async function addExtraCharge(ctx: TenantCtx, sessionId: string, input: { label: string; amount: number; qty: number }) {
  const s = await prisma.tableSession.findFirst({ where: { id: sessionId, restaurantId: { in: ctx.restaurantIds } } });
  if (!s) throw new AppError("Sesión no encontrada", "NOT_FOUND");
  if (s.status === "PAID" || s.status === "CANCELLED") throw new AppError("La mesa está cerrada", "CLOSED");
  const e = await prisma.$transaction(async (tx) => {
    const e = await tx.extraCharge.create({ data: { sessionId, label: input.label.trim().slice(0, 80), amount: input.amount, qty: input.qty, staffId: ctx.actor.type === "staff" ? ctx.actor.id : null } });
    await audit(ctx, { action: "extra.add", entity: "ExtraCharge", entityId: e.id, restaurantId: s.restaurantId, sessionId, data: { label: e.label, amount: e.amount, qty: e.qty } }, tx);
    return e;
  });
  await publishMany([[`session:${sessionId}`, { type: "session.updated", sessionId }]]);
  return e;
}

export async function voidExtraCharge(ctx: TenantCtx, sessionId: string, chargeId: string) {
  const s = await prisma.tableSession.findFirst({ where: { id: sessionId, restaurantId: { in: ctx.restaurantIds } } });
  if (!s) throw new AppError("Sesión no encontrada", "NOT_FOUND");
  await prisma.$transaction(async (tx) => {
    const e = await tx.extraCharge.update({ where: { id: chargeId, sessionId }, data: { voidedAt: await now() } });
    await audit(ctx, { action: "extra.void", entity: "ExtraCharge", entityId: e.id, restaurantId: s.restaurantId, sessionId, data: { label: e.label } }, tx);
  });
  await publishMany([[`session:${sessionId}`, { type: "session.updated", sessionId }]]);
}

export async function addDiscount(ctx: TenantCtx, sessionId: string, input: { type: "PERCENT" | "AMOUNT"; value: number; reason: string }) {
  const s = await prisma.tableSession.findFirst({ where: { id: sessionId, restaurantId: { in: ctx.restaurantIds } } });
  if (!s) throw new AppError("Sesión no encontrada", "NOT_FOUND");
  if (s.status === "PAID" || s.status === "CANCELLED") throw new AppError("La mesa está cerrada", "CLOSED");
  if (input.type === "PERCENT" && (input.value <= 0 || input.value > 100)) throw new AppError("Porcentaje no válido", "BAD_VALUE");
  if (input.type === "AMOUNT" && input.value <= 0) throw new AppError("Importe no válido", "BAD_VALUE");
  await prisma.$transaction(async (tx) => {
    const d = await tx.discount.create({ data: { sessionId, type: input.type, value: input.value, reason: input.reason.trim().slice(0, 120), staffId: ctx.actor.type === "staff" ? ctx.actor.id : null } });
    await audit(ctx, { action: "discount.add", entity: "Discount", entityId: d.id, restaurantId: s.restaurantId, sessionId, data: { type: d.type, value: d.value, reason: d.reason } }, tx);
  });
  await publishMany([[`session:${sessionId}`, { type: "session.updated", sessionId }]]);
}

export async function removeDiscount(ctx: TenantCtx, sessionId: string, discountId: string) {
  const s = await prisma.tableSession.findFirst({ where: { id: sessionId, restaurantId: { in: ctx.restaurantIds } } });
  if (!s) throw new AppError("Sesión no encontrada", "NOT_FOUND");
  await prisma.$transaction(async (tx) => {
    const d = await tx.discount.delete({ where: { id: discountId, sessionId } });
    await audit(ctx, { action: "discount.remove", entity: "Discount", entityId: d.id, restaurantId: s.restaurantId, sessionId, data: { type: d.type, value: d.value } }, tx);
  });
  await publishMany([[`session:${sessionId}`, { type: "session.updated", sessionId }]]);
}

// ───────────────────────────── Waiter calls ─────────────────────────────

export async function createWaiterCall(p: Participant, reason: "HELP" | "DRINKS" | "BILL" | "OTHER", message?: string | null) {
  const session = await prisma.tableSession.findUniqueOrThrow({ where: { id: p.sessionId }, include: { table: true } });
  if (session.status === "PAID" || session.status === "CANCELLED") throw new AppError("La mesa está cerrada", "CLOSED");
  const pending = await prisma.waiterCall.findFirst({ where: { sessionId: p.sessionId, status: "PENDING", reason } });
  if (pending) return pending;
  const call = await prisma.waiterCall.create({ data: { restaurantId: session.restaurantId, sessionId: p.sessionId, reason, message: message?.slice(0, 140) ?? null } });
  await audit({ organizationId: p.organizationId, actor: { type: "guest", id: p.sessionDeviceId, name: p.actorName } }, { action: "call.create", entity: "WaiterCall", entityId: call.id, restaurantId: session.restaurantId, sessionId: p.sessionId, data: { reason } });
  await publishMany([[`restaurant:${session.restaurantId}`, { type: "waiter.called", callId: call.id, sessionId: p.sessionId, tableCode: session.table.code, reason }]]);
  return call;
}

export async function resolveWaiterCall(ctx: TenantCtx, callId: string) {
  const call = await prisma.waiterCall.findFirst({ where: { id: callId, restaurantId: { in: ctx.restaurantIds } } });
  if (!call) throw new AppError("Aviso no encontrado", "NOT_FOUND");
  if (call.status === "RESOLVED") return;
  await prisma.$transaction(async (tx) => {
    await tx.waiterCall.update({ where: { id: callId }, data: { status: "RESOLVED", resolvedAt: await now(), resolvedByStaffId: ctx.actor.type === "staff" ? ctx.actor.id : null } });
    await audit(ctx, { action: "call.resolve", entity: "WaiterCall", entityId: callId, restaurantId: call.restaurantId, sessionId: call.sessionId, data: { reason: call.reason } }, tx);
  });
  await publishMany([[`restaurant:${call.restaurantId}`, { type: "waiter.call.resolved", callId }]]);
}
