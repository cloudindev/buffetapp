/** Pure helpers shared by the buffet-menus client components (no server deps). */
import { effectiveRules, resolveOffer, type MenuConfig, type ProductInfo, type ResolvedOffer, type RestaurantRulesInput } from "@/domain/menu";
import { dayContext, resolveMenuPrice, ruleMatches } from "@/domain/pricing";
import { addDays, localParts, parseHHmm, weekdayOf, zonedToUtc } from "@/lib/time";
import { formatMoney } from "@/lib/money";
import { WEEK_ORDER, type CategoryDTO, type HolidayDTO, type MenuDTO, type PriceRuleDTO, type ProductDTO } from "./types";

/** Translator of the `admin.buffetMenus` namespace (useTranslations("admin.buffetMenus")). */
export type Tr = (key: string, values?: Record<string, string | number>) => string;

// ───────────────────────────── Days & times ─────────────────────────────

const dayShort = (t: Tr, d: number) => t(`days.short.${d}`);
export const dayName = (t: Tr, d: number) => t(`days.name.${d}`);

const sameSet = (a: number[], b: number[]) => a.length === b.length && b.every((x) => a.includes(x));

/** "Todos los días", "L–V", "Fin de semana", "L, X, V"… */
export function daysLabel(t: Tr, days: number[]): string {
  if (days.length === 0 || days.length === 7) return t("days.everyDay");
  if (sameSet(days, [0, 6])) return t("days.weekend");
  if (days.length === 1) {
    const n = dayName(t, days[0]!);
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  // Contiguous run in Monday-first order → "L–J"
  const idx = WEEK_ORDER.map((d, i) => (days.includes(d) ? i : -1)).filter((i) => i >= 0);
  const contiguous = idx.every((v, i) => i === 0 || v === idx[i - 1]! + 1);
  if (contiguous && idx.length >= 3) return `${dayShort(t, WEEK_ORDER[idx[0]!]!)}–${dayShort(t, WEEK_ORDER[idx[idx.length - 1]!]!)}`;
  return WEEK_ORDER.filter((d) => days.includes(d)).map((d) => dayShort(t, d)).join(", ");
}

export function safeMinutes(s: string): number | null {
  try {
    return parseHHmm(s);
  } catch {
    return null;
  }
}

export const isOvernight = (r: Pick<PriceRuleDTO, "startTime" | "endTime">) => {
  const s = safeMinutes(r.startTime);
  const e = safeMinutes(r.endTime);
  return s != null && e != null && e <= s;
};

export function ruleSummary(t: Tr, r: PriceRuleDTO): string {
  const bits = [daysLabel(t, r.daysOfWeek), `${r.startTime}–${r.endTime}`];
  if (r.onHolidays !== "ANY") bits.push(t(`holidays.${r.onHolidays}`).toLowerCase());
  if (r.excludeHolidayEve) bits.push(t("summary.exceptEves"));
  if (r.includeHolidayEve) bits.push(t("summary.plusEves"));
  return bits.join(" · ");
}

/** `intlLocale`: BCP 47 tag of the panel language (ADMIN_INTL_LOCALE). */
export function formatLongDate(date: string, intlLocale: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(intlLocale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

/** Next date (>= from) with the given weekday. */
export function nextWeekday(from: string, weekday: number) {
  const diff = (weekday - weekdayOf(from) + 7) % 7;
  return addDays(from, diff);
}

// ───────────────────────────── Menu config ─────────────────────────────

export function buildMenuConfig(menu: MenuDTO, restaurantRules: RestaurantRulesInput, categories: CategoryDTO[]): MenuConfig {
  const cats = Object.fromEntries(menu.categoryRules.map((c) => [c.categoryId, { mode: c.mode, quotaPerPerson: c.quotaPerPerson, countsForLimit: c.countsForLimit }]));
  const { quotas, ...overrides } = menu.rules;
  const rules = effectiveRules(restaurantRules, { ...overrides, extra: { quotas } }, cats);
  for (const q of rules.quotas) if (!q.label && q.categoryIds?.[0]) q.label = categories.find((c) => c.id === q.categoryIds![0])?.name ?? "";
  return {
    id: menu.id,
    type: menu.type,
    includesDrinks: menu.includesDrinks,
    includesDessert: menu.includesDessert,
    excludeMixed: menu.excludeMixed,
    defaultMode: menu.defaultMode,
    products: Object.fromEntries(menu.products.map((p) => [p.productId, { mode: p.mode, supplementPrice: p.supplementPrice, maxPerPersonPerRound: p.maxPerPersonPerRound, maxPerSession: p.maxPerSession }])),
    categories: cats,
    rules,
  };
}

export function productInfo(p: ProductDTO, cat: CategoryDTO | undefined): ProductInfo {
  return {
    id: p.id,
    number: p.number,
    name: p.name,
    categoryId: p.categoryId,
    categoryKind: cat?.kind ?? "FOOD",
    countsAsDishes: p.countsAsDishes,
    aLaCartePrice: p.aLaCartePrice,
    isMixed: p.isMixed,
    soldOut: p.soldOut,
    active: p.active && (cat?.active ?? true),
  };
}

export type OfferView = { text: string; tone: "included" | "supplement" | "carta" | "off" | "warn"; title: string };

/** Human label for a resolved offer: "Incluido" / "+3,50 €" / "Precio carta 2,50 €" / "No disponible". */
export function offerView(t: Tr, o: ResolvedOffer, menu: MenuConfig, p: ProductInfo, currency: string): OfferView {
  if (o.available) {
    if (o.priceMode === "INCLUDED") return { text: t("offer.included"), tone: "included", title: t("offer.includedTitle") };
    if (o.priceMode === "SUPPLEMENT") return { text: `+${formatMoney(o.unitPrice, currency)}`, tone: "supplement", title: t("offer.supplementTitle") };
    return { text: t("offer.carta", { price: formatMoney(o.unitPrice, currency) }), tone: "carta", title: t("offer.cartaTitle") };
  }
  if (o.reason === "INACTIVE") return { text: t("offer.inactive"), tone: "off", title: t("offer.inactiveTitle") };
  if (o.reason === "NO_PRICE") return { text: t("offer.noPrice"), tone: "warn", title: t("offer.noPriceTitle") };
  if (menu.excludeMixed && p.isMixed) return { text: t("offer.notAvailable"), tone: "off", title: t("offer.mixedTitle") };
  return { text: t("offer.notAvailable"), tone: "off", title: t("offer.notOfferedTitle") };
}

export { resolveOffer };

// ───────────────────────────── Simulator ─────────────────────────────

export type RuleVerdict = { rule: PriceRuleDTO; matches: boolean; reasons: string[] };

export type Simulation = {
  date: string;
  time: string;
  at: Date;
  weekday: number;
  holiday: HolidayDTO | null;
  eveOf: HolidayDTO | null;
  winner: PriceRuleDTO | null;
  verdicts: RuleVerdict[];
  why: string[];
};

/** Mirrors the matching logic of src/domain/pricing.ts to explain *why* each rule (doesn't) apply. */
function explain(t: Tr, rule: PriceRuleDTO, date: string, minutes: number, hol: Map<string, string>): RuleVerdict {
  const start = safeMinutes(rule.startTime);
  const end = safeMinutes(rule.endTime);
  if (start == null || end == null) return { rule, matches: false, reasons: [t("sim.reason.invalidTime")] };
  let serviceDate: string | null = null;
  if (end > start) serviceDate = minutes >= start && minutes < end ? date : null;
  else if (minutes >= start) serviceDate = date;
  else if (minutes < end) serviceDate = addDays(date, -1);
  const span = { start: rule.startTime, end: rule.endTime };
  if (!serviceDate) return { rule, matches: false, reasons: [t("sim.reason.outside", span)] };
  const reasons: string[] = [];
  if (serviceDate !== date) reasons.push(t("sim.reason.overnight", { day: dayName(t, weekdayOf(serviceDate)) }));
  const day = dayContext(serviceDate, new Set(hol.keys()));
  const holName = hol.get(serviceDate);
  const eveName = hol.get(addDays(serviceDate, 1));
  const days = t(`days.plural.${day.weekday}`);
  if (rule.onHolidays === "ONLY" && !day.isHoliday) return { rule, matches: false, reasons: [...reasons, t("sim.reason.onlyHolidaysNot")] };
  if (rule.onHolidays === "EXCLUDE" && day.isHoliday) return { rule, matches: false, reasons: [...reasons, t("sim.reason.notOnHolidays", { name: holName ?? "" })] };
  if (rule.excludeHolidayEve && day.isHolidayEve) return { rule, matches: false, reasons: [...reasons, t("sim.reason.notOnEves", { name: eveName ?? "" })] };
  if (rule.onHolidays === "ONLY") reasons.push(t("sim.reason.isHoliday", { name: holName ?? "" }));
  if (rule.daysOfWeek.length === 0) reasons.push(t("sim.reason.everyDay"));
  else if (rule.daysOfWeek.includes(day.weekday)) reasons.push(t("sim.reason.appliesOn", { days }));
  else if (rule.includeHolidayEve && day.isHolidayEve) reasons.push(t("sim.reason.eve", { name: eveName ?? "" }));
  else return { rule, matches: false, reasons: [...reasons, t("sim.reason.notOn", { days })] };
  reasons.push(t("sim.reason.within", span));
  return { rule, matches: true, reasons };
}

export function simulate(t: Tr, rules: PriceRuleDTO[], timezone: string, holidays: HolidayDTO[], date: string, time: string): Simulation | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || safeMinutes(time) == null) return null;
  const at = zonedToUtc(date, time, timezone);
  const local = localParts(at, timezone);
  const hol = new Map(holidays.map((h) => [h.date, h.name]));
  const restaurant = { timezone, holidays: holidays.map((h) => h.date) };
  const winner = resolveMenuPrice({ priceRules: rules }, restaurant, at);
  const verdicts = rules.map((r) => {
    const v = explain(t, r, local.date, local.minutes, hol);
    // Source of truth is the domain function; the explanation must agree with it.
    const truth = ruleMatches(r, restaurant, at);
    return truth === v.matches ? v : { ...v, matches: truth };
  });
  const why: string[] = [];
  const matched = verdicts.filter((v) => v.matches);
  if (winner) {
    const others = matched.filter((v) => v.rule.id !== winner.id);
    if (others.length === 0) why.push(t("sim.why.only"));
    else {
      const ties = others.filter((v) => v.rule.priority === winner.priority);
      const lower = others.filter((v) => v.rule.priority < winner.priority);
      if (lower.length) why.push(t("sim.why.priority", { priority: String(winner.priority), others: lower.map((v) => t("sim.why.ruleWithPriority", { label: v.rule.label, priority: String(v.rule.priority) })).join(", ") }));
      if (ties.length) why.push(t("sim.why.tie", { others: ties.map((v) => t("sim.why.rule", { label: v.rule.label })).join(", ") }));
    }
  }
  return {
    date: local.date,
    time,
    at,
    weekday: local.weekday,
    holiday: hol.has(local.date) ? { date: local.date, name: hol.get(local.date)! } : null,
    eveOf: hol.has(addDays(local.date, 1)) ? { date: addDays(local.date, 1), name: hol.get(addDays(local.date, 1))! } : null,
    winner,
    verdicts,
    why,
  };
}

// ───────────────────────────── Weekly calendar ─────────────────────────────

export type Segment = { rule: PriceRuleDTO; ruleIndex: number; start: number; end: number; contested: boolean };

/**
 * For a typical (non-holiday, non-eve) weekday — or a generic holiday when `weekday` is "holiday" —
 * returns the winning rule per contiguous time segment (minutes 0–1440), mirroring resolveMenuPrice.
 */
export function daySegments(rules: PriceRuleDTO[], weekday: number | "holiday", step = 15): Segment[] {
  const out: Segment[] = [];
  const applies = (r: PriceRuleDTO, day: number | "holiday") => {
    if (day === "holiday") return r.onHolidays !== "EXCLUDE" && (r.daysOfWeek.length === 0 || r.onHolidays === "ONLY");
    if (r.onHolidays === "ONLY") return false;
    return r.daysOfWeek.length === 0 || r.daysOfWeek.includes(day);
  };
  /** Which service day a minute of this column belongs to for the rule, or null if outside the window. */
  const serviceDay = (r: PriceRuleDTO, m: number): number | "holiday" | null => {
    const s = safeMinutes(r.startTime);
    const e = safeMinutes(r.endTime);
    if (s == null || e == null || s === e) return null;
    if (e > s) return m >= s && m < e ? weekday : null;
    if (m >= s) return weekday;
    if (m < e) return weekday === "holiday" ? "holiday" : (weekday + 6) % 7;
    return null;
  };
  for (let m = 0; m < 1440; m += step) {
    let best: { r: PriceRuleDTO; i: number } | null = null;
    let count = 0;
    for (const [i, r] of rules.entries()) {
      const day = serviceDay(r, m);
      if (day == null || !applies(r, day)) continue;
      count++;
      if (!best || r.priority > best.r.priority) best = { r, i };
    }
    const last = out[out.length - 1];
    if (best && last && last.rule.id === best.r.id && last.end === m) {
      last.end = m + step;
      last.contested ||= count > 1;
    } else if (best) out.push({ rule: best.r, ruleIndex: best.i, start: m, end: m + step, contested: count > 1 });
  }
  return out;
}

export function priceFrom(rules: PriceRuleDTO[]) {
  if (!rules.length) return null;
  return Math.min(...rules.map((r) => r.adultPrice));
}
