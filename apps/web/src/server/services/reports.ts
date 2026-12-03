import "server-only";
import { computeBill } from "@/domain/bill";
import { addDays, localParts, serviceOf, zonedToUtc } from "@/lib/time";
import { AUDIT_LABELS } from "../audit";
import type { TenantDb } from "../tenant";

/**
 * Reports computed from raw operational tables (not DailyStat):
 *  - Revenue, guests and tickets come from PAID sessions opened in the range (computeBill).
 *  - Cancelled sessions are excluded from revenue but counted in operation metrics.
 *  - Kitchen metrics include every round sent in the range (the food was cooked).
 * The service day runs from 05:00 to 05:00 local time.
 */

export const REPORT_PRESETS = ["today", "yesterday", "7d", "30d", "month", "custom"] as const;
export type ReportPreset = (typeof REPORT_PRESETS)[number];
export const REPORT_TABS = ["sales", "guests", "kitchen", "ops", "staff"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];

export const PRESET_LABEL: Record<ReportPreset, string> = {
  today: "Hoy",
  yesterday: "Ayer",
  "7d": "Últimos 7 días",
  "30d": "Últimos 30 días",
  month: "Mes actual",
  custom: "Personalizado",
};

export type ReportRange = { preset: ReportPreset; from: string; to: string; days: number; fromUtc: Date; toUtc: Date };

const MAX_DAYS = 366;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function daysBetween(from: string, to: string) {
  const [a, b] = [from, to].map((d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)));
  return Math.round((b - a) / 86_400_000) + 1;
}

function isValidDate(s: string | undefined | null): s is string {
  if (!s || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Local service day (05:00 → 05:00) a timestamp belongs to. */
export function serviceDayOf(at: Date, tz: string) {
  const p = localParts(at, tz);
  return p.minutes < 300 ? addDays(p.date, -1) : p.date;
}

function makeRange(preset: ReportPreset, from: string, to: string, tz: string): ReportRange {
  return { preset, from, to, days: daysBetween(from, to), fromUtc: zonedToUtc(from, "05:00", tz), toUtc: zonedToUtc(addDays(to, 1), "05:00", tz) };
}

/** Resolves the requested range (presets or custom dates) and the previous period of equal length. */
export function resolveRange(input: { preset?: string | null; from?: string | null; to?: string | null }, tz: string, at: Date) {
  const today = serviceDayOf(at, tz);
  let preset: ReportPreset = (REPORT_PRESETS as readonly string[]).includes(input.preset ?? "") ? (input.preset as ReportPreset) : "7d";
  if (!input.preset && (isValidDate(input.from) || isValidDate(input.to))) preset = "custom";
  let from: string;
  let to: string;
  switch (preset) {
    case "today":
      from = to = today;
      break;
    case "yesterday":
      from = to = addDays(today, -1);
      break;
    case "30d":
      from = addDays(today, -29);
      to = today;
      break;
    case "month":
      from = `${today.slice(0, 8)}01`;
      to = today;
      break;
    case "custom": {
      const f = isValidDate(input.from) ? input.from : isValidDate(input.to) ? input.to : addDays(today, -6);
      const t = isValidDate(input.to) ? input.to : f;
      [from, to] = f <= t ? [f, t] : [t, f];
      if (daysBetween(from, to) > MAX_DAYS) from = addDays(to, -(MAX_DAYS - 1));
      break;
    }
    default:
      from = addDays(today, -6);
      to = today;
  }
  const current = makeRange(preset, from, to, tz);
  const prevTo = addDays(from, -1);
  const previous = makeRange(preset, addDays(prevTo, -(current.days - 1)), prevTo, tz);
  return { current, previous, today };
}

// ───────────────────────────── Types ─────────────────────────────

export type NamedAmount = { name: string; qty: number; amount: number };

export type StaffReportRow = {
  id: string | null;
  name: string;
  role: string | null;
  active: boolean;
  tablesOpened: number;
  guests: number;
  revenue: number;
  tablesClosed: number;
  collected: number;
  callsResolved: number;
  avgResponseSec: number | null;
  cancelledUnits: number;
  cancelledLines: number;
  discounts: number;
  discountAmount: number;
};

export type ReportData = {
  range: { preset: ReportPreset; from: string; to: string; days: number };
  summary: {
    revenue: number;
    sessionsPaid: number;
    sessionsCancelled: number;
    sessionsOpen: number;
    guests: number;
    adults: number;
    children: number;
    infants: number;
    avgTicketGuest: number;
    avgTicketTable: number;
    avgPartySize: number;
    menuRevenue: number;
    supplements: number;
    drinks: number;
    otherALaCarte: number;
    extras: number;
    discounts: number;
    vat: number;
    paid: number;
    dishes: number;
    desserts: number;
    drinkUnits: number;
    dishesPerGuest: number;
    rounds: number;
    roundsPerSession: number;
    avgSessionMin: number | null;
    avgPrepSec: number | null;
    medianPrepSec: number | null;
    avgServeSec: number | null;
    calls: number;
    avgCallResponseSec: number | null;
    cancelledUnits: number;
    cancelledRounds: number;
    tableRotation: number;
    activeTables: number;
  };
  days: { date: string; revenue: number; lunch: number; dinner: number; other: number; sessions: number; guests: number; adults: number; children: number; infants: number; dishes: number; avgTicketGuest: number }[];
  services: { key: "LUNCH" | "DINNER" | "OTHER"; label: string; sessions: number; guests: number; revenue: number; avgTicketGuest: number }[];
  menus: { name: string; sessions: number; guests: number; revenue: number; menuRevenue: number; avgTicketGuest: number; dishes: number; dishesPerGuest: number }[];
  supplements: NamedAmount[];
  drinks: NamedAmount[];
  extras: NamedAmount[];
  discounts: { reason: string; count: number; amount: number }[];
  payments: { method: string; label: string; count: number; amount: number }[];
  hours: { hour: number; sessions: number; guests: number }[];
  products: { id: string; name: string; kind: string; station: string | null; qty: number; cancelled: number; avgPrepSec: number | null }[];
  bottom: { id: string; name: string; qty: number }[];
  stations: { id: string | null; name: string; color: string | null; units: number; lines: number; avgPrepSec: number | null; avgServeSec: number | null; cancelled: number }[];
  heatmap: number[][];
  cancellations: { name: string; units: number; lines: number }[];
  roundsDist: { rounds: string; sessions: number }[];
  calls: { reason: string; label: string; count: number; resolved: number; autoClosed: number; pending: number; avgResponseSec: number | null }[];
  staff: StaffReportRow[];
};

export const SERVICE_LABEL = { LUNCH: "Mediodía", DINNER: "Noche", OTHER: "Fuera de servicio" } as const;
export const METHOD_LABEL: Record<string, string> = { CASH: "Efectivo", CARD: "Tarjeta", OTHER: "Otro" };
export const CALL_REASON_LABEL: Record<string, string> = { HELP: "Ayuda", DRINKS: "Bebidas", BILL: "Cuenta", OTHER: "Otro" };
const KIND_LABEL: Record<string, string> = { FOOD: "Comida", DRINK: "Bebida", DESSERT: "Postre" };

const sec = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 1000;
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const ratio = (a: number, b: number) => (b > 0 ? a / b : 0);
const div = (a: number, b: number) => (b > 0 ? Math.round(a / b) : 0);

export function productName(nameI18n: unknown, fallback = "Producto") {
  if (nameI18n && typeof nameI18n === "object") {
    const o = nameI18n as Record<string, string>;
    return o.es || Object.values(o).find(Boolean) || fallback;
  }
  return fallback;
}

function bump<K>(m: Map<K, NamedAmount>, key: K, name: string, qty: number, amount: number) {
  const x = m.get(key);
  if (x) {
    x.qty += qty;
    x.amount += amount;
  } else m.set(key, { name, qty, amount });
}

const sessionInclude = {
  table: { select: { code: true } },
  orders: { include: { items: true } },
  extraCharges: true,
  discounts: true,
  payments: true,
} as const;

// ───────────────────────────── Builder ─────────────────────────────

export async function buildReport(rdb: TenantDb, restaurantId: string, tz: string, range: ReportRange): Promise<ReportData> {
  const inRange = { gte: range.fromUtc, lt: range.toUtc };
  const [sessions, calls, staffMembers, stations, catalog, activeTables] = await Promise.all([
    rdb.tableSession.findMany({ where: { restaurantId, openedAt: inRange }, include: sessionInclude, orderBy: { openedAt: "asc" } }),
    rdb.waiterCall.findMany({ where: { restaurantId, createdAt: inRange } }),
    rdb.staffMember.findMany({ where: { restaurantId }, select: { id: true, name: true, role: true, active: true }, orderBy: { name: "asc" } }),
    rdb.kdsStation.findMany({ where: { restaurantId }, select: { id: true, name: true, color: true }, orderBy: { sortOrder: "asc" } }),
    rdb.product.findMany({ where: { restaurantId, active: true }, select: { id: true, nameI18n: true, category: { select: { kind: true } } } }),
    rdb.table.count({ where: { restaurantId, active: true } }),
  ]);

  // Day buckets
  const dayList: string[] = [];
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) dayList.push(d);
  const days = new Map(dayList.map((date) => [date, { date, revenue: 0, lunch: 0, dinner: 0, other: 0, sessions: 0, guests: 0, adults: 0, children: 0, infants: 0, dishes: 0, avgTicketGuest: 0 }]));
  const services = new Map((["LUNCH", "DINNER", "OTHER"] as const).map((k) => [k, { key: k, label: SERVICE_LABEL[k], sessions: 0, guests: 0, revenue: 0, avgTicketGuest: 0 }]));
  const menus = new Map<string, ReportData["menus"][number]>();
  const supplements = new Map<string, NamedAmount>();
  const drinks = new Map<string, NamedAmount>();
  const extras = new Map<string, NamedAmount>();
  const discounts = new Map<string, { reason: string; count: number; amount: number }>();
  const payments = new Map<string, ReportData["payments"][number]>();
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, sessions: 0, guests: 0 }));
  const heatmap = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  const stationName = new Map(stations.map((s) => [s.id, s]));
  const products = new Map<string, { id: string; name: string; kind: string; station: string | null; qty: number; cancelled: number; prep: number[] }>();
  const stationAgg = new Map<string | null, { units: number; lines: number; prep: number[]; serve: number[]; cancelled: number }>();
  const cancellations = new Map<string, { name: string; units: number; lines: number }>();
  const roundsDist = new Map<string, number>();

  type StaffAgg = Omit<StaffReportRow, "avgResponseSec"> & { response: number[] };
  const staffRows = new Map<string | null, StaffAgg>();
  const staffById = new Map(staffMembers.map((s) => [s.id, s]));
  const staffRow = (id: string | null): StaffAgg => {
    const key = id && staffById.has(id) ? id : null;
    let r = staffRows.get(key);
    if (!r) {
      const sm = key ? staffById.get(key)! : null;
      r = { id: key, name: sm?.name ?? "Sin empleado (backoffice o sistema)", role: sm?.role ?? null, active: sm?.active ?? true, tablesOpened: 0, guests: 0, revenue: 0, tablesClosed: 0, collected: 0, callsResolved: 0, response: [], cancelledUnits: 0, cancelledLines: 0, discounts: 0, discountAmount: 0 };
      staffRows.set(key, r);
    }
    return r;
  };
  for (const s of staffMembers) if (s.active && s.role !== "KITCHEN") staffRow(s.id);

  const sum = { revenue: 0, paid: 0, menuRevenue: 0, supplements: 0, drinks: 0, otherALaCarte: 0, extras: 0, discounts: 0, vat: 0, adults: 0, children: 0, infants: 0, foodPaid: 0 };
  let sessionsPaid = 0, sessionsCancelled = 0, sessionsOpen = 0;
  let dishes = 0, desserts = 0, drinkUnits = 0, rounds = 0, cancelledUnits = 0, cancelledRounds = 0;
  const durations: number[] = [];
  const prepAll: number[] = [];
  const serveAll: number[] = [];

  for (const s of sessions) {
    const guests = s.adults + s.children + s.infants;
    const opener = staffRow(s.openedByStaffId);
    opener.tablesOpened += 1;
    opener.guests += guests;
    if (s.status === "CANCELLED") sessionsCancelled++;
    else if (s.status !== "PAID") sessionsOpen++;

    // Rounds (guest rounds only; drinks added by staff are not rounds)
    const guestRounds = s.orders.filter((o) => o.status !== "CANCELLED" && !o.sentByStaffId).length;
    rounds += guestRounds;
    cancelledRounds += s.orders.filter((o) => o.status === "CANCELLED").length;
    if (s.status !== "OPEN" && s.status !== "BILL_REQUESTED") {
      const bucket = guestRounds >= 6 ? "6+" : String(guestRounds);
      roundsDist.set(bucket, (roundsDist.get(bucket) ?? 0) + 1);
    }

    // Kitchen: every sent item, regardless of the session outcome
    for (const o of s.orders) {
      for (const it of o.items) {
        const cancelled = o.status === "CANCELLED" || it.status === "CANCELLED";
        const p = products.get(it.productId) ?? { id: it.productId, name: it.productName, kind: it.categoryKind, station: it.kdsStationId ? stationName.get(it.kdsStationId)?.name ?? null : null, qty: 0, cancelled: 0, prep: [] };
        products.set(it.productId, p);
        const st = stationAgg.get(it.kdsStationId) ?? { units: 0, lines: 0, prep: [], serve: [], cancelled: 0 };
        stationAgg.set(it.kdsStationId, st);
        if (cancelled) {
          p.cancelled += it.qty;
          st.cancelled += it.qty;
          cancelledUnits += it.qty;
          const c = cancellations.get(it.productId) ?? { name: it.productName, units: 0, lines: 0 };
          c.units += it.qty;
          c.lines += 1;
          cancellations.set(it.productId, c);
          if (it.status === "CANCELLED") {
            const r = staffRow(it.cancelledByStaffId);
            r.cancelledUnits += it.qty;
            r.cancelledLines += 1;
          }
          continue;
        }
        p.qty += it.qty;
        st.units += it.qty;
        st.lines += 1;
        if (it.categoryKind === "FOOD") dishes += it.qty;
        else if (it.categoryKind === "DESSERT") desserts += it.qty;
        else drinkUnits += it.qty;
        if (it.categoryKind !== "DRINK") {
          const lp = localParts(o.sentAt, tz);
          heatmap[lp.weekday][lp.hour] += it.qty;
        }
        if (it.readyAt) {
          const prep = sec(o.sentAt, it.readyAt);
          if (prep >= 0) {
            prepAll.push(prep);
            st.prep.push(prep);
            p.prep.push(prep);
          }
          if (it.servedAt) {
            const serve = sec(it.readyAt, it.servedAt);
            if (serve >= 0) {
              serveAll.push(serve);
              st.serve.push(serve);
            }
          }
        }
      }
    }

    if (s.status !== "PAID") continue;

    // ── Sales: PAID sessions only
    sessionsPaid++;
    const items = s.orders.flatMap((o) => (o.status === "CANCELLED" ? [] : o.items.filter((i) => i.status !== "CANCELLED")));
    const b = computeBill({ session: s, items, extras: s.extraCharges, discounts: s.discounts, payments: s.payments });
    let drinksALC = 0, drinksSupp = 0, food = 0;
    for (const it of items) {
      if (it.categoryKind === "FOOD") food += it.qty;
      if (it.priceMode === "SUPPLEMENT" && it.unitPrice > 0 && it.categoryKind !== "DRINK") bump(supplements, it.productId, it.productName, it.qty, it.qty * it.unitPrice);
      if (it.categoryKind === "DRINK") {
        const amount = it.priceMode === "INCLUDED" ? 0 : it.qty * it.unitPrice;
        if (it.priceMode === "A_LA_CARTE") drinksALC += amount;
        if (it.priceMode === "SUPPLEMENT") drinksSupp += amount;
        bump(drinks, it.productId, it.productName, it.qty, amount);
      }
    }
    for (const e of s.extraCharges) if (!e.voidedAt) bump(extras, e.label, e.label, e.qty, e.qty * e.amount);
    const discAmount = new Map(b.discounts.map((d) => [d.id, d.amount]));
    for (const d of s.discounts) {
      const amount = discAmount.get(d.id) ?? 0;
      const k = d.reason.trim() || "Sin motivo";
      const x = discounts.get(k) ?? { reason: k, count: 0, amount: 0 };
      x.count += 1;
      x.amount += amount;
      discounts.set(k, x);
      const r = staffRow(d.staffId);
      r.discounts += 1;
      r.discountAmount += amount;
    }
    for (const p of s.payments) {
      const x = payments.get(p.method) ?? { method: p.method, label: METHOD_LABEL[p.method] ?? p.method, count: 0, amount: 0 };
      x.count += 1;
      x.amount += p.amount;
      payments.set(p.method, x);
      staffRow(p.staffId).collected += p.amount;
    }

    sum.revenue += b.total;
    sum.paid += b.paid;
    sum.menuRevenue += b.guestsTotal;
    sum.supplements += b.supplementsTotal - drinksSupp;
    sum.drinks += drinksALC + drinksSupp;
    sum.otherALaCarte += b.aLaCarteTotal - drinksALC;
    sum.extras += b.extrasTotal;
    sum.discounts += b.discountTotal;
    sum.vat += b.vatAmount;
    sum.adults += s.adults;
    sum.children += s.children;
    sum.infants += s.infants;
    sum.foodPaid += food;
    opener.revenue += b.total;
    if (s.closedByStaffId) staffRow(s.closedByStaffId).tablesClosed += 1;
    if (s.closedAt) durations.push(sec(s.openedAt, s.closedAt) / 60);

    const day = days.get(serviceDayOf(s.openedAt, tz));
    const svc = serviceOf(localParts(s.openedAt, tz).minutes);
    if (day) {
      day.revenue += b.total;
      day[svc === "LUNCH" ? "lunch" : svc === "DINNER" ? "dinner" : "other"] += b.total;
      day.sessions += 1;
      day.guests += guests;
      day.adults += s.adults;
      day.children += s.children;
      day.infants += s.infants;
      day.dishes += food;
    }
    const sv = services.get(svc)!;
    sv.sessions += 1;
    sv.guests += guests;
    sv.revenue += b.total;
    const m = menus.get(s.menuNameSnapshot) ?? { name: s.menuNameSnapshot, sessions: 0, guests: 0, revenue: 0, menuRevenue: 0, avgTicketGuest: 0, dishes: 0, dishesPerGuest: 0 };
    m.sessions += 1;
    m.guests += guests;
    m.revenue += b.total;
    m.menuRevenue += b.guestsTotal;
    m.dishes += food;
    menus.set(s.menuNameSnapshot, m);
    const h = hours[localParts(s.openedAt, tz).hour];
    h.sessions += 1;
    h.guests += guests;
  }

  // Waiter calls created in range
  const callAgg = new Map<string, { reason: string; label: string; count: number; resolved: number; autoClosed: number; pending: number; response: number[] }>();
  const responseAll: number[] = [];
  for (const c of calls) {
    const x = callAgg.get(c.reason) ?? { reason: c.reason, label: CALL_REASON_LABEL[c.reason] ?? c.reason, count: 0, resolved: 0, autoClosed: 0, pending: 0, response: [] };
    callAgg.set(c.reason, x);
    x.count += 1;
    if (c.status !== "RESOLVED") x.pending += 1;
    else if (c.resolvedByStaffId && c.resolvedAt) {
      const r = sec(c.createdAt, c.resolvedAt);
      x.resolved += 1;
      x.response.push(r);
      responseAll.push(r);
      const sr = staffRow(c.resolvedByStaffId);
      sr.callsResolved += 1;
      sr.response.push(r);
    } else x.autoClosed += 1;
  }

  const guests = sum.adults + sum.children + sum.infants;
  for (const d of days.values()) d.avgTicketGuest = div(d.revenue, d.guests);
  for (const s of services.values()) s.avgTicketGuest = div(s.revenue, s.guests);
  for (const m of menus.values()) {
    m.avgTicketGuest = div(m.revenue, m.guests);
    m.dishesPerGuest = ratio(m.dishes, m.guests);
  }

  const productList = [...products.values()].map((p) => ({ id: p.id, name: p.name, kind: KIND_LABEL[p.kind] ?? p.kind, station: p.station, qty: p.qty, cancelled: p.cancelled, avgPrepSec: avg(p.prep) })).sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));
  const orderedFood = new Map(productList.map((p) => [p.id, p.qty]));
  const bottom = catalog
    .filter((p) => p.category.kind !== "DRINK")
    .map((p) => ({ id: p.id, name: productName(p.nameI18n), qty: orderedFood.get(p.id) ?? 0 }))
    .sort((a, b) => a.qty - b.qty || a.name.localeCompare(b.name))
    .slice(0, 10);

  const sortAmount = (m: Map<unknown, NamedAmount>) => [...m.values()].sort((a, b) => b.amount - a.amount || b.qty - a.qty);
  const roundsOrder = ["0", "1", "2", "3", "4", "5", "6+"];

  return {
    range: { preset: range.preset, from: range.from, to: range.to, days: range.days },
    summary: {
      revenue: sum.revenue,
      sessionsPaid,
      sessionsCancelled,
      sessionsOpen,
      guests,
      adults: sum.adults,
      children: sum.children,
      infants: sum.infants,
      avgTicketGuest: div(sum.revenue, guests),
      avgTicketTable: div(sum.revenue, sessionsPaid),
      avgPartySize: ratio(guests, sessionsPaid),
      menuRevenue: sum.menuRevenue,
      supplements: sum.supplements,
      drinks: sum.drinks,
      otherALaCarte: sum.otherALaCarte,
      extras: sum.extras,
      discounts: sum.discounts,
      vat: sum.vat,
      paid: sum.paid,
      dishes,
      desserts,
      drinkUnits,
      dishesPerGuest: ratio(sum.foodPaid, guests),
      rounds,
      roundsPerSession: ratio(rounds, sessions.length),
      avgSessionMin: avg(durations),
      avgPrepSec: avg(prepAll),
      medianPrepSec: median(prepAll),
      avgServeSec: avg(serveAll),
      calls: calls.length,
      avgCallResponseSec: avg(responseAll),
      cancelledUnits,
      cancelledRounds,
      tableRotation: ratio(sessionsPaid, activeTables * range.days),
      activeTables,
    },
    days: [...days.values()],
    services: [...services.values()],
    menus: [...menus.values()].sort((a, b) => b.revenue - a.revenue),
    supplements: sortAmount(supplements),
    drinks: sortAmount(drinks),
    extras: sortAmount(extras),
    discounts: [...discounts.values()].sort((a, b) => b.amount - a.amount),
    payments: [...payments.values()].sort((a, b) => b.amount - a.amount),
    hours,
    products: productList,
    bottom,
    stations: [...stationAgg.entries()]
      .map(([id, s]) => ({ id, name: id ? stationName.get(id)?.name ?? "Estación eliminada" : "Sin estación (barra/camarero)", color: id ? stationName.get(id)?.color ?? null : null, units: s.units, lines: s.lines, avgPrepSec: avg(s.prep), avgServeSec: avg(s.serve), cancelled: s.cancelled }))
      .sort((a, b) => b.units - a.units),
    heatmap,
    cancellations: [...cancellations.values()].sort((a, b) => b.units - a.units),
    roundsDist: roundsOrder.map((r) => ({ rounds: r, sessions: roundsDist.get(r) ?? 0 })),
    calls: [...callAgg.values()].map(({ response, ...c }) => ({ ...c, avgResponseSec: avg(response) })).sort((a, b) => b.count - a.count),
    staff: [...staffRows.values()]
      .map(({ response, ...r }) => ({ ...r, avgResponseSec: avg(response) }))
      .sort((a, b) => (a.id === null ? 1 : b.id === null ? -1 : b.revenue - a.revenue || b.tablesOpened - a.tablesOpened || a.name.localeCompare(b.name))),
  };
}

// ───────────────────────────── Per-waiter drill-down ─────────────────────────────

export type StaffSessionRow = {
  id: string;
  tableCode: string;
  status: string;
  openedAt: string;
  closedAt: string | null;
  guests: number;
  adults: number;
  children: number;
  infants: number;
  menu: string;
  rounds: number;
  total: number | null;
  closedBy: string | null;
};

/** Sessions opened by a staff member in the range (newest first). */
export async function staffSessions(rdb: TenantDb, restaurantId: string, staffId: string, range: ReportRange): Promise<StaffSessionRow[]> {
  const [rows, staff] = await Promise.all([
    rdb.tableSession.findMany({ where: { restaurantId, openedByStaffId: staffId, openedAt: { gte: range.fromUtc, lt: range.toUtc } }, include: sessionInclude, orderBy: { openedAt: "desc" }, take: 500 }),
    rdb.staffMember.findMany({ where: { restaurantId }, select: { id: true, name: true } }),
  ]);
  const names = new Map(staff.map((s) => [s.id, s.name]));
  return rows.map((s) => {
    const items = s.orders.flatMap((o) => (o.status === "CANCELLED" ? [] : o.items.filter((i) => i.status !== "CANCELLED")));
    const b = computeBill({ session: s, items, extras: s.extraCharges, discounts: s.discounts, payments: s.payments });
    return {
      id: s.id,
      tableCode: s.table.code,
      status: s.status,
      openedAt: s.openedAt.toISOString(),
      closedAt: s.closedAt?.toISOString() ?? null,
      guests: s.adults + s.children + s.infants,
      adults: s.adults,
      children: s.children,
      infants: s.infants,
      menu: s.menuNameSnapshot,
      rounds: s.orders.filter((o) => o.status !== "CANCELLED" && !o.sentByStaffId).length,
      total: s.status === "CANCELLED" ? null : b.total,
      closedBy: s.closedByStaffId ? names.get(s.closedByStaffId) ?? null : null,
    };
  });
}

// ───────────────────────────── Session timeline ─────────────────────────────

export type TimelineEntry = { id: string; at: string; action: string; label: string; actor: string; actorType: string; detail: string | null };

const GUEST_WORDS = (a: unknown, c: unknown, i: unknown) =>
  [
    [Number(a) || 0, "adulto", "adultos"],
    [Number(c) || 0, "niño", "niños"],
    [Number(i) || 0, "bebé", "bebés"],
  ]
    .filter(([n]) => (n as number) > 0)
    .map(([n, s, p]) => `${n} ${n === 1 ? s : p}`)
    .join(", ");

const euros = (cents: unknown) => (typeof cents === "number" ? new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(cents / 100) : null);

/** Human summary of an audit entry payload. */
export function describeAudit(action: string, data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  switch (action) {
    case "session.open":
      return [d.table && `Mesa ${d.table}`, GUEST_WORDS(d.adults, d.children, d.infants), d.menu && `${d.menu}${d.priceLabel ? ` (${d.priceLabel})` : ""}`].filter(Boolean).join(" · ");
    case "session.update_guests": {
      const g = (x: unknown) => (x && typeof x === "object" ? GUEST_WORDS((x as Record<string, unknown>).adults, (x as Record<string, unknown>).children, (x as Record<string, unknown>).infants) : "");
      return d.to ? `${g(d.from) || "—"} → ${g(d.to) || "—"}` : GUEST_WORDS(d.adults, d.children, d.infants) || null;
    }
    case "session.change_menu":
    case "session.move_table":
      return d.from || d.to ? `${d.from ?? "—"} → ${d.to ?? "—"}${d.priceLabel ? ` (${d.priceLabel})` : ""}` : null;
    case "session.merge_table":
      return d.merged ? `Mesa ${d.merged} unida a ${d.into ?? "esta mesa"}` : null;
    case "round.sent":
      return [d.round != null && `Ronda ${d.round}`, d.dishes != null && `${d.dishes} platos`].filter(Boolean).join(" · ") || null;
    case "call.create":
    case "call.resolve":
      return d.reason ? CALL_REASON_LABEL[String(d.reason)] ?? String(d.reason) : null;
    case "device.kick":
    case "device.join":
      return [d.nickname, d.via].filter(Boolean).join(" · ") || null;
    case "session.pay":
      return [euros(d.amount ?? d.total), d.method && METHOD_LABEL[String(d.method)]].filter(Boolean).join(" · ") || null;
    case "session.cancel":
      return d.reason ? `Motivo: ${d.reason}` : null;
    case "discount.add":
      return [d.type === "PERCENT" ? `${d.value}%` : euros(d.value), d.reason].filter(Boolean).join(" · ") || null;
    case "extra.add":
      if (Array.isArray(d.items)) return d.items.map(String).join(", ");
      return [d.label, d.qty && Number(d.qty) > 1 ? `×${d.qty}` : null, euros(d.amount)].filter(Boolean).join(" · ") || null;
  }
  const parts: string[] = [];
  for (const [k, v] of Object.entries(d)) {
    if (v == null || k.toLowerCase().endsWith("id") || k.toLowerCase().endsWith("hash")) continue;
    if (Array.isArray(v)) {
      if (v.length && v.every((x) => typeof x === "string" || typeof x === "number")) parts.push(v.join(", "));
      continue;
    }
    if (typeof v === "object") continue;
    parts.push(`${k}: ${String(v)}`);
    if (parts.length >= 4) break;
  }
  return parts.length ? parts.join(" · ") : null;
}

export async function sessionTimeline(rdb: TenantDb, sessionId: string): Promise<TimelineEntry[]> {
  const logs = await rdb.auditLog.findMany({ where: { sessionId }, orderBy: { createdAt: "asc" }, take: 1000 });
  return logs.map((l) => ({
    id: l.id,
    at: l.createdAt.toISOString(),
    action: l.action,
    label: AUDIT_LABELS[l.action] ?? l.action,
    actor: l.actorName ?? "Sistema",
    actorType: l.actor.split(":")[0] ?? "system",
    detail: describeAudit(l.action, l.data),
  }));
}

