import "server-only";
import { prisma } from "../db";
import { computeBill } from "@/domain/bill";
import { localParts, zonedToUtc, addDays } from "@/lib/time";

/** Recomputes the DailyStat summary row for the local day of `at` (idempotent). */
export async function refreshDailyStats(restaurantId: string, at: Date) {
  const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId } });
  const date = localParts(at, r.timezone).date;
  const from = zonedToUtc(date, "05:00", r.timezone); // service day starts at 05:00 local
  const to = zonedToUtc(addDays(date, 1), "05:00", r.timezone);
  const sessions = await prisma.tableSession.findMany({
    where: { restaurantId, status: "PAID", openedAt: { gte: from, lt: to } },
    include: { orders: { include: { items: true } }, extraCharges: true, discounts: true, payments: true },
  });
  let revenue = 0, supplements = 0, drinks = 0, dishes = 0, rounds = 0, adults = 0, children = 0, infants = 0;
  for (const s of sessions) {
    const items = s.orders.flatMap((o) => (o.status === "CANCELLED" ? [] : o.items));
    const b = computeBill({ session: s, items, extras: s.extraCharges, discounts: s.discounts });
    revenue += b.total;
    supplements += b.supplementsTotal;
    drinks += items.filter((i) => i.categoryKind === "DRINK" && i.status !== "CANCELLED").reduce((x, i) => x + i.qty * i.unitPrice, 0);
    dishes += items.filter((i) => i.categoryKind === "FOOD" && i.status !== "CANCELLED").reduce((x, i) => x + i.qty, 0);
    rounds += s.orders.filter((o) => o.status !== "CANCELLED" && !o.sentByStaffId).length;
    adults += s.adults;
    children += s.children;
    infants += s.infants;
  }
  const data = { sessions: sessions.length, adults, children, infants, revenue, supplements, drinks, dishes, rounds };
  await prisma.dailyStat.upsert({ where: { restaurantId_date: { restaurantId, date } }, create: { restaurantId, date, ...data }, update: data });
  return data;
}
