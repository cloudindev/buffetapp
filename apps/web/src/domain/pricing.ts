import { addDays, localParts, parseHHmm, weekdayOf } from "@/lib/time";

export type HolidayMatch = "ANY" | "ONLY" | "EXCLUDE";

export type PriceRuleInput = {
  id: string;
  label: string;
  /** 0 = Sunday … 6 = Saturday. Empty = every day. */
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  onHolidays: HolidayMatch;
  excludeHolidayEve: boolean;
  includeHolidayEve?: boolean;
  adultPrice: number;
  childPrice: number;
  infantPrice: number;
  priority: number;
};

export type PricingRestaurant = {
  timezone: string;
  /** Local holiday dates "YYYY-MM-DD" */
  holidays: string[];
};

export type DayContext = {
  date: string;
  weekday: number;
  isHoliday: boolean;
  isHolidayEve: boolean;
};

export function dayContext(date: string, holidays: Set<string>): DayContext {
  return {
    date,
    weekday: weekdayOf(date),
    isHoliday: holidays.has(date),
    isHolidayEve: holidays.has(addDays(date, 1)),
  };
}

function dayMatches(rule: PriceRuleInput, day: DayContext): boolean {
  if (rule.onHolidays === "ONLY" && !day.isHoliday) return false;
  if (rule.onHolidays === "EXCLUDE" && day.isHoliday) return false;
  if (rule.excludeHolidayEve && day.isHolidayEve) return false;
  if (rule.daysOfWeek.length === 0) return true;
  if (rule.daysOfWeek.includes(day.weekday)) return true;
  if (rule.includeHolidayEve && day.isHolidayEve) return true;
  return false;
}

/**
 * Returns whether `minutes` falls inside the rule window for the given day,
 * and which calendar day the service belongs to (windows may cross midnight,
 * e.g. 20:00–01:00: at 00:30 the service belongs to the previous day).
 */
function windowDay(rule: PriceRuleInput, date: string, minutes: number): string | null {
  const start = parseHHmm(rule.startTime);
  const end = parseHHmm(rule.endTime);
  if (end > start) return minutes >= start && minutes < end ? date : null;
  // Overnight window
  if (minutes >= start) return date;
  if (minutes < end) return addDays(date, -1);
  return null;
}

export function ruleMatches(rule: PriceRuleInput, restaurant: PricingRestaurant, at: Date): boolean {
  const holidays = new Set(restaurant.holidays);
  const p = localParts(at, restaurant.timezone);
  const serviceDate = windowDay(rule, p.date, p.minutes);
  if (!serviceDate) return false;
  return dayMatches(rule, dayContext(serviceDate, holidays));
}

/**
 * Resolves which price rule applies to a buffet menu at a given instant, evaluated in the
 * restaurant timezone. Considers weekday, time window, holidays and holiday eves.
 * When several match, the highest `priority` wins (ties: first declared).
 */
export function resolveMenuPrice<R extends PriceRuleInput>(
  menu: { priceRules: R[] },
  restaurant: PricingRestaurant,
  at: Date,
): R | null {
  let best: R | null = null;
  for (const rule of menu.priceRules) {
    if (!ruleMatches(rule, restaurant, at)) continue;
    if (!best || rule.priority > best.priority) best = rule;
  }
  return best;
}

export type GuestCounts = { adults: number; children: number; infants: number };

export function guestsTotal(rule: Pick<PriceRuleInput, "adultPrice" | "childPrice" | "infantPrice">, g: GuestCounts) {
  return g.adults * rule.adultPrice + g.children * rule.childPrice + g.infants * rule.infantPrice;
}

/** Height/age helper shown to waiters when opening a table (Infinity menu policy). */
export const CHILD_POLICY = {
  infantMaxAgeYears: 3,
  infantMaxHeightCm: 100,
  childMaxHeightCm: 130,
} as const;
