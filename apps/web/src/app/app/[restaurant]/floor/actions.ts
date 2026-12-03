"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { prisma } from "@/server/db";
import { publishMany } from "@/server/realtime";
import { now } from "@/server/clock";
import { ensureFreshPin } from "@/server/services/sessions";
import { getAdminT, type AdminT } from "@/i18n/admin";
import type { Channel, RealtimeEvent } from "@/realtime/events";

const GRID = 20;
const snap = (v: number) => Math.max(0, Math.round(v / GRID) * GRID);

/** Tells waiter tablets (plan view) and other floor editors that the layout changed. */
async function announce(restaurantId: string, tableIds: string[]) {
  if (!tableIds.length) return;
  const active = await prisma.tableSession.findMany({ where: { restaurantId, tableId: { in: tableIds }, status: { in: ["OPEN", "BILL_REQUESTED"] } }, select: { id: true, tableId: true, status: true } });
  const byTable = new Map(active.map((s) => [s.tableId, s]));
  await publishMany(
    tableIds.map((id) => [`restaurant:${restaurantId}`, { type: "table.updated", tableId: id, sessionId: byTable.get(id)?.id ?? null, status: byTable.get(id)?.status ?? null }] as [Channel, RealtimeEvent]),
  );
}

const layoutInput = z.object({
  restaurantId: z.string().min(1),
  positions: z
    .array(z.object({ id: z.string().min(1), posX: z.number().finite().min(0).max(20_000), posY: z.number().finite().min(0).max(20_000) }))
    .min(1)
    .max(500),
});

/** Persists table positions on the floor plan (snapped to the 20 px grid). */
export async function saveLayout(input: z.input<typeof layoutInput>) {
  return run(async () => {
    const d = layoutInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    const ids = [...new Set(d.positions.map((p) => p.id))];
    const owned = await r.rdb.table.count({ where: { id: { in: ids } } });
    if (owned !== ids.length) throw new AppError((await getAdminT("floor"))("errors.tableNotFound"), "NOT_FOUND", 404);
    await prisma.$transaction(d.positions.map((p) => prisma.table.updateMany({ where: { id: p.id, restaurantId: d.restaurantId }, data: { posX: snap(p.posX), posY: snap(p.posY) } })));
    revalidatePath(`/app/${r.restaurant.slug}/floor`);
    await announce(d.restaurantId, ids);
    return { saved: ids.length };
  });
}

const pinInput = z.object({ restaurantId: z.string().min(1), sessionId: z.string().min(1) });

/**
 * Current join PIN of an open table, for the floor plan panel. Rotates it if it is due (same as
 * the waiter tablet and the kiosk). `msLeft` is measured on the server clock, so the panel can
 * schedule its refresh without trusting the browser's clock.
 */
export async function getTablePin(input: z.input<typeof pinInput>) {
  return run(async () => {
    const d = pinInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    const s = await r.rdb.tableSession.findFirst({ where: { id: d.sessionId }, select: { id: true, status: true } });
    if (!s) throw new AppError((await getAdminT("floor"))("errors.tableNotFound"), "NOT_FOUND", 404);
    if (s.status !== "OPEN") return null;
    const p = await ensureFreshPin(s.id);
    const msLeft = Math.max(0, p.rotatedAt.getTime() + p.rotationMinutes * 60_000 - (await now()).getTime());
    return { pin: p.pin, rotationMinutes: p.rotationMinutes, msLeft };
  });
}

const makeTableInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string().min(1),
    id: z.string().min(1),
    shape: z.enum(["SQUARE", "ROUND", "RECT"]).optional(),
    seats: z.number().int().min(1, t("errors.minSeats")).max(40, t("errors.maxSeats")).optional(),
    zoneId: z.string().min(1).nullable().optional(),
  });
type TableInput = z.input<ReturnType<typeof makeTableInput>>;

/** Updates the floor-plan properties of a table: shape, seats and zone. */
export async function updateTableLayout(input: TableInput) {
  return run(async () => {
    const t = await getAdminT("floor");
    const d = makeTableInput(t).parse(input);
    const r = await restaurantAction(d.restaurantId);
    const table = await r.rdb.table.findFirst({ where: { id: d.id } });
    if (!table) throw new AppError(t("errors.tableNotFound"), "NOT_FOUND", 404);
    if (d.zoneId) {
      const zone = await r.rdb.zone.findFirst({ where: { id: d.zoneId } });
      if (!zone) throw new AppError(t("errors.zoneNotFound"), "NOT_FOUND", 404);
    }
    await prisma.table.update({
      where: { id: table.id },
      data: { ...(d.shape ? { shape: d.shape } : {}), ...(d.seats ? { seats: d.seats } : {}), ...(d.zoneId !== undefined ? { zoneId: d.zoneId } : {}) },
    });
    revalidatePath(`/app/${r.restaurant.slug}/floor`);
    revalidatePath(`/app/${r.restaurant.slug}/tables`);
    await announce(d.restaurantId, [table.id]);
    return { id: table.id };
  });
}
