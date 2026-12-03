"use server";
import { parseSettings } from "@/lib/settings";
import { z } from "zod";
import { cookies } from "next/headers";
import { prisma } from "@/server/db";
import { run } from "@/server/action";
import { AppError, GUEST_COOKIE, getDevice, getGuest } from "@/server/context";
import { LOCALE_COOKIE, isLocale } from "@/i18n/config";
import { kioskParticipant, requestBill, sessionState } from "@/server/services/sessions";
import { addToCart, clearCart, createWaiterCall, RoundRejected, sendRound, setCartNote, setCartQty } from "@/server/services/orders";
import { getGuestCatalog } from "@/server/services/catalog";
import { joinWithPin, type GeoSignal } from "@/server/services/join";
import { roundErrorMessage } from "@/domain/rules";
import { getLocale } from "next-intl/server";
import { guestErrorMessage } from "@/i18n/guest-errors";
import type { ActionResult } from "@/lib/actions";

/** The diner's language (cookie set by the language switcher, else Accept-Language). */
async function guestLocale() {
  const l = await getLocale().catch(() => "es");
  return isLocale(l) ? l : "es";
}

/** `run` for diner-facing actions: error messages come back in the diner's language. */
async function runGuest<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  const r = await run(fn);
  if (r.ok) return r;
  return { ...r, error: guestErrorMessage(r.code, r.params, await guestLocale(), r.error) };
}

const id = z.string().min(1).max(64);
const geo = z.object({ lat: z.number(), lng: z.number(), accuracy: z.number() }).nullable().optional();

/**
 * The caller's participation in a session: the table's kiosk tablet (paired device assigned to
 * the table) or a guest phone (httpOnly cookie bound to a SessionDevice).
 */
async function participant(sessionId: string) {
  const session = await prisma.tableSession.findUnique({ where: { id: sessionId }, include: { restaurant: true } });
  if (!session) throw new AppError("Mesa no encontrada", "NOT_FOUND", 404);
  const device = await getDevice();
  if (device?.type === "KIOSK" && device.restaurantId === session.restaurantId && device.assignedTableId && (device.assignedTableId === session.tableId || session.mergedTableIds.includes(device.assignedTableId))) {
    const sd = await kioskParticipant(device.id, session.id);
    return { session, sd, kind: "KIOSK" as const, p: { sessionDeviceId: sd.id, sessionId, restaurantId: session.restaurantId, organizationId: session.restaurant.organizationId, actorName: `Tablet ${device.name}` } };
  }
  const g = await getGuest(sessionId);
  if (!g) throw new AppError("No estás unido a esta mesa", "NOT_JOINED", 403);
  if (g.revokedAt) throw new AppError("Este dispositivo ya no está conectado a la mesa", "DEVICE_REVOKED", 403);
  return { session, sd: g, kind: "GUEST" as const, p: { sessionDeviceId: g.id, sessionId, restaurantId: session.restaurantId, organizationId: session.restaurant.organizationId, actorName: `${g.emoji ?? ""} ${g.nickname ?? "Comensal"}`.trim() } };
}

export async function guestState(input: { sessionId: string }) {
  return runGuest(async () => {
    const sessionId = id.parse(input.sessionId);
    const pt = await participant(sessionId).catch((e) => {
      // Revoked/closed guests still get the final state to show "thank you"
      if (e instanceof AppError && e.code === "DEVICE_REVOKED") return null;
      throw e;
    });
    const state = await sessionState(sessionId, { includePin: pt?.kind === "KIOSK", viewerDeviceId: pt?.sd.id ?? null });
    if (pt?.kind === "GUEST") prisma.sessionDevice.update({ where: { id: pt.sd.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
    return { ...state, me: pt ? { id: pt.sd.id, kind: pt.kind, emoji: pt.sd.emoji, nickname: pt.sd.nickname } : null };
  });
}
export type GuestStateData = Extract<Awaited<ReturnType<typeof guestState>>, { ok: true }>["data"];

export async function guestCatalog(input: { sessionId: string; locale: string }) {
  return runGuest(async () => {
    const sessionId = id.parse(input.sessionId);
    const { session } = await participant(sessionId).catch(async (e) => {
      if (e instanceof AppError && e.code === "DEVICE_REVOKED") return { session: await prisma.tableSession.findUniqueOrThrow({ where: { id: sessionId } }) };
      throw e;
    });
    const locale = isLocale(input.locale) ? input.locale : "es";
    return getGuestCatalog(session.restaurantId, session.menuId, locale);
  });
}

const cartOp = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), productId: id, qty: z.number().int().min(1).max(50), note: z.string().max(140).nullable().optional() }),
  z.object({ op: z.literal("qty"), cartItemId: id, qty: z.number().int().min(0).max(99) }),
  z.object({ op: z.literal("note"), cartItemId: id, note: z.string().max(140).nullable() }),
  z.object({ op: z.literal("clear") }),
]);

export async function guestCart(sessionId: string, input: z.input<typeof cartOp>) {
  return runGuest(async () => {
    const a = cartOp.parse(input);
    const { p, session } = await participant(id.parse(sessionId));
    const notes = parseSettings(session.restaurant.settings).dishNotes;
    switch (a.op) {
      case "add":
        return addToCart(p, a.productId, a.qty, notes ? a.note : null);
      case "qty":
        return setCartQty(p, a.cartItemId, a.qty);
      case "note":
        return setCartNote(p, a.cartItemId, notes ? a.note : null);
      case "clear":
        return clearCart(p);
    }
  });
}

/** Sends the shared cart as the next round. Validation errors come back as a readable list. */
export async function guestSendRound(input: { sessionId: string; clientRequestId?: string }) {
  return runGuest(async () => {
    const { p } = await participant(id.parse(input.sessionId));
    try {
      const r = await sendRound(p);
      return { orderId: r.order.id, roundNumber: r.order.roundNumber, dishes: r.dishes };
    } catch (e) {
      if (e instanceof RoundRejected) {
        const locale = await guestLocale();
        throw new AppError(e.errors.map((x) => roundErrorMessage(x, locale)).join(" "), "ROUND_REJECTED", 422);
      }
      throw e;
    }
  });
}

export async function guestCallWaiter(input: { sessionId: string; reason: "HELP" | "DRINKS" | "OTHER"; message?: string | null }) {
  return runGuest(async () => {
    const d = z.object({ sessionId: id, reason: z.enum(["HELP", "DRINKS", "OTHER"]), message: z.string().max(140).nullable().optional() }).parse(input);
    const { p } = await participant(d.sessionId);
    await createWaiterCall(p, d.reason, d.message);
  });
}

export async function guestRequestBill(input: { sessionId: string }) {
  return runGuest(async () => {
    const { p, session } = await participant(id.parse(input.sessionId));
    await requestBill({ organizationId: p.organizationId, restaurantIds: [session.restaurantId], actor: { type: "guest", id: p.sessionDeviceId, name: p.actorName } }, session.id);
  });
}

export async function guestSetNickname(input: { sessionId: string; nickname: string; emoji?: string }) {
  return runGuest(async () => {
    const d = z.object({ sessionId: id, nickname: z.string().trim().min(1).max(20), emoji: z.string().max(8).optional() }).parse(input);
    const { sd, kind } = await participant(d.sessionId);
    if (kind !== "GUEST") throw new AppError("Solo los móviles pueden cambiar el apodo", "FORBIDDEN", 403);
    await prisma.sessionDevice.update({ where: { id: sd.id }, data: { nickname: d.nickname, emoji: d.emoji ?? undefined } });
    const { publishMany } = await import("@/server/realtime");
    await publishMany([[`session:${d.sessionId}`, { type: "cart.updated", sessionId: d.sessionId }]]);
  });
}

export async function setLocale(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}

/** QR (/t/[qrToken]) or manual code (/[slug]) + PIN. */
export async function guestJoin(input: { qrToken?: string; slug?: string; tableCode?: string; pin: string; geo?: GeoSignal }) {
  return runGuest(async () => {
    const d = z.object({ qrToken: z.string().max(64).optional(), slug: z.string().max(80).optional(), tableCode: z.string().trim().max(12).optional(), pin: z.string().trim(), geo }).parse(input);
    let table: { id: string } | null = null;
    let via: "QR_PIN" | "CODE_PIN" = "QR_PIN";
    if (d.qrToken) table = await prisma.table.findUnique({ where: { qrToken: d.qrToken }, select: { id: true } });
    else if (d.slug && d.tableCode) {
      via = "CODE_PIN";
      const r = await prisma.restaurant.findUnique({ where: { slug: d.slug }, select: { id: true, settings: true } });
      if (r) table = await prisma.table.findFirst({ where: { restaurantId: r.id, active: true, code: { equals: d.tableCode.replace(/\s+/g, ""), mode: "insensitive" } }, select: { id: true } });
      if (!table) throw new AppError(`No existe la mesa ${d.tableCode.toUpperCase()}. Revisa el código.`, "NOT_FOUND", 404, { table: d.tableCode.toUpperCase() });
    }
    if (!table) throw new AppError("Mesa no encontrada", "NOT_FOUND", 404);
    return joinWithPin(table.id, d.pin, via, d.geo ?? null);
  });
}

/** Leaves the table on this phone (deletes the guest cookie). */
export async function guestLeave() {
  (await cookies()).delete(GUEST_COOKIE);
}
