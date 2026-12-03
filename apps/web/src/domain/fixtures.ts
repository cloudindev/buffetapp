/**
 * Canonical seed configuration for "Perla Sushi" (demo) pricing & rules.
 * Shared by prisma/seed.ts and unit tests so both stay in sync.
 */
import type { PriceRuleInput } from "./pricing";

export const OPENING_HOURS = {
  mon: [["13:00", "16:30"], ["20:00", "23:30"]],
  tue: [["13:00", "16:30"], ["20:00", "23:30"]],
  wed: [["13:00", "16:30"], ["20:00", "23:30"]],
  thu: [["13:00", "16:30"], ["20:00", "23:30"]],
  fri: [["13:00", "16:30"], ["20:00", "23:30"]],
  sat: [["13:00", "16:30"], ["20:00", "23:30"]],
  sun: [["13:00", "16:30"], ["20:00", "23:30"]],
} as const;

type SeedRule = Omit<PriceRuleInput, "id">;

const r = (rule: SeedRule): SeedRule => rule;

/** Infinity · All you can eat */
export const INFINITY_PRICE_RULES: SeedRule[] = [
  r({ label: "Mediodía L–V", daysOfWeek: [1, 2, 3, 4, 5], startTime: "13:00", endTime: "16:30", onHolidays: "EXCLUDE", excludeHolidayEve: false, adultPrice: 1890, childPrice: 1290, infantPrice: 0, priority: 10 }),
  r({ label: "Noche L–J", daysOfWeek: [1, 2, 3, 4], startTime: "20:00", endTime: "23:30", onHolidays: "EXCLUDE", excludeHolidayEve: false, adultPrice: 2490, childPrice: 1290, infantPrice: 0, priority: 10 }),
  r({ label: "Viernes noche", daysOfWeek: [5], startTime: "20:00", endTime: "23:30", onHolidays: "ANY", excludeHolidayEve: false, adultPrice: 2690, childPrice: 1490, infantPrice: 0, priority: 20 }),
  r({ label: "Fin de semana", daysOfWeek: [0, 6], startTime: "13:00", endTime: "23:30", onHolidays: "ANY", excludeHolidayEve: false, adultPrice: 2690, childPrice: 1490, infantPrice: 0, priority: 20 }),
  r({ label: "Festivos", daysOfWeek: [], startTime: "13:00", endTime: "23:30", onHolidays: "ONLY", excludeHolidayEve: false, adultPrice: 2690, childPrice: 1490, infantPrice: 0, priority: 30 }),
];

/** Menú del día: L–J mediodía salvo festivo y víspera de festivo */
export const MENU_DEL_DIA_PRICE_RULES: SeedRule[] = [
  r({ label: "Mediodía L–J", daysOfWeek: [1, 2, 3, 4], startTime: "13:00", endTime: "16:30", onHolidays: "EXCLUDE", excludeHolidayEve: true, adultPrice: 1690, childPrice: 1690, infantPrice: 0, priority: 10 }),
];

/** Takeaway: todos los días en horario de apertura */
export const TAKEAWAY_PRICE_RULES: SeedRule[] = [
  r({ label: "Takeaway", daysOfWeek: [], startTime: "12:00", endTime: "23:59", onHolidays: "ANY", excludeHolidayEve: false, adultPrice: 2790, childPrice: 2790, infantPrice: 0, priority: 0 }),
];

export const INFINITY_RULES = {
  maxDishesPerPersonPerRound: 4,
  roundIntervalMinutes: 8,
  intervalStartsOn: "SENT" as const,
  maxRounds: null as number | null,
  maxSessionMinutes: null as number | null,
  childrenCountForLimit: true,
  infantsCountForLimit: false,
  drinksCountForLimit: false,
  dessertsCountForLimit: false,
  wastePolicyText:
    "Pide lo que vayas a comer: la comida que sobre en la mesa podrá cobrarse a precio de carta.",
};

export const withIds = (rules: SeedRule[], prefix: string): PriceRuleInput[] =>
  rules.map((rule, i) => ({ ...rule, id: `${prefix}-${i}` }));
