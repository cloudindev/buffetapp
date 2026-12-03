import "server-only";
import { kitchenTicket } from "@/server/printing/templates";
import { now } from "@/server/clock";
import type { TenantDb } from "@/server/tenant";

export type SampleTicketOptions = { printerId: string | null; paperWidth: 58 | 80; charset: string; largeNumbers: boolean };

/**
 * Renders the real kitchen ticket template with sample data (MESA C4, round 3) so the admin
 * sees exactly what the kitchen will get with the given paper width and options.
 */
export async function renderSampleTicket(rdb: TenantDb, restaurant: { name: string; timezone: string }, o: SampleTicketOptions) {
  const [waiter, menu, route] = await Promise.all([
    rdb.staffMember.findFirst({ where: { active: true, role: "WAITER" }, orderBy: { createdAt: "asc" }, select: { name: true } }),
    rdb.buffetMenu.findFirst({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { name: true } }),
    o.printerId ? rdb.printRoute.findFirst({ where: { printerId: o.printerId, kdsStationId: { not: null } }, include: { kdsStation: { select: { name: true } } } }) : null,
  ]);
  const t = kitchenTicket(
    {
      restaurantName: restaurant.name,
      tableCode: "C4",
      roundNumber: 3,
      sentAt: await now(),
      timezone: restaurant.timezone,
      guests: { adults: 2, children: 1, infants: 0 },
      menuName: menu?.name ?? "Buffet libre",
      openedByName: waiter?.name ?? "Camarero",
      stationName: route?.kdsStation?.name ?? null,
      shortCode: "K7F2Q",
      items: [
        { number: 91, name: "Ura sake", qty: 2, note: "sin sésamo" },
        { number: 14, name: "Gyozas de pollo", qty: 1 },
        { number: 203, name: "Tataki de atún con salsa ponzu", qty: 1 },
      ],
    },
    { paperWidth: o.paperWidth, charset: o.charset, copies: 1, cutPaper: true, beep: false, largeNumbers: o.largeNumbers },
  );
  return { text: t.text, paperWidth: o.paperWidth };
}
