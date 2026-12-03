import type { CategoryKind, MenuProductMode, MenuType, QuotaGroup, RestaurantRulesInput } from "@/domain/menu";
import type { HolidayMatch } from "@/domain/pricing";

export type I18n = { es: string; en: string; fr: string; de: string; zh: string };

export type PriceRuleDTO = {
  id: string;
  label: string;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  onHolidays: HolidayMatch;
  excludeHolidayEve: boolean;
  includeHolidayEve: boolean;
  adultPrice: number;
  childPrice: number;
  infantPrice: number;
  priority: number;
};

export type MenuProductDTO = {
  productId: string;
  mode: MenuProductMode;
  supplementPrice: number | null;
  maxPerPersonPerRound: number | null;
  maxPerSession: number | null;
};

export type CategoryRuleDTO = {
  categoryId: string;
  mode: MenuProductMode;
  quotaPerPerson: number | null;
  countsForLimit: boolean | null;
};

export type MenuRulesDTO = {
  [K in keyof RestaurantRulesInput]: RestaurantRulesInput[K] | null;
} & { quotas: QuotaGroup[] };

export type MenuDTO = {
  id: string;
  name: string;
  nameI18n: I18n;
  type: MenuType;
  description: string;
  includesDrinks: boolean;
  includesDessert: boolean;
  excludeMixed: boolean;
  defaultMode: MenuProductMode;
  color: string | null;
  active: boolean;
  sortOrder: number;
  sessionCount: number;
  openSessionCount: number;
  priceRules: PriceRuleDTO[];
  products: MenuProductDTO[];
  categoryRules: CategoryRuleDTO[];
  rules: MenuRulesDTO;
};

export type CategoryDTO = { id: string; name: string; kind: CategoryKind; icon: string | null; active: boolean };

export type ProductDTO = {
  id: string;
  number: number | null;
  name: string;
  categoryId: string;
  aLaCartePrice: number | null;
  isMixed: boolean;
  active: boolean;
  soldOut: boolean;
  countsAsDishes: number;
};

export type HolidayDTO = { date: string; name: string };

export type PageData = {
  restaurantId: string;
  slug: string;
  timezone: string;
  currency: string;
  today: string;
  menus: MenuDTO[];
  categories: CategoryDTO[];
  products: ProductDTO[];
  holidays: HolidayDTO[];
  restaurantRules: RestaurantRulesInput;
};

export const EMPTY_MENU_RULES: MenuRulesDTO = {
  maxDishesPerPersonPerRound: null,
  roundIntervalMinutes: null,
  intervalStartsOn: null,
  maxRounds: null,
  maxSessionMinutes: null,
  childrenCountForLimit: null,
  infantsCountForLimit: null,
  drinksCountForLimit: null,
  dessertsCountForLimit: null,
  wastePolicyText: null,
  quotas: [],
};

export const MENU_TYPE: Record<MenuType, { label: string; short: string; description: string }> = {
  UNLIMITED_ROUNDS: {
    label: "Buffet libre por rondas",
    short: "Por rondas",
    description: "Los comensales piden en rondas, con un máximo de platos por persona y un tiempo entre rondas.",
  },
  FIXED_QUOTA: {
    label: "Menú cerrado con cupos",
    short: "Cupos",
    description: "Cada persona tiene un número fijo de unidades, por ejemplo 4 platos + 1 bebida + café.",
  },
  TAKEAWAY: {
    label: "Para llevar",
    short: "Takeaway",
    description: "Un número de platos por persona para llevar. Normalmente sin combinados.",
  },
};

export const KIND_LABEL: Record<CategoryKind, string> = { FOOD: "Comida", DRINK: "Bebida", DESSERT: "Postre" };

export const MODE_LABEL: Record<MenuProductMode, string> = {
  INCLUDED: "Incluido",
  SUPPLEMENT: "Suplemento",
  NOT_AVAILABLE: "No disponible",
};

export const HOLIDAY_LABEL: Record<HolidayMatch, string> = {
  ANY: "También en festivos",
  ONLY: "Solo festivos",
  EXCLUDE: "Excepto festivos",
};

/** Monday-first display order (stored values are 0 = Sunday … 6 = Saturday). */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const DAY_SHORT = ["D", "L", "M", "X", "J", "V", "S"] as const;
export const DAY_ABBR = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;
export const DAY_NAME = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] as const;

export const MENU_COLORS = ["#FFB4AA", "#7AA7FF", "#5BD69A", "#F06A6A", "#F2B84B", "#C38CFF", "#4FD1C5", "#FF8FB1"];

/** Distinct hues for price-rule blocks in the weekly calendar. */
export const RULE_COLORS = ["#FFB4AA", "#7AA7FF", "#5BD69A", "#C38CFF", "#F2B84B", "#4FD1C5", "#FF8FB1", "#F06A6A"];

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;
