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

/** Menu types in display order (labels: admin.buffetMenus.types.<TYPE>). */
export const MENU_TYPES: readonly MenuType[] = ["UNLIMITED_ROUNDS", "FIXED_QUOTA", "TAKEAWAY"];

/** Monday-first display order (stored values are 0 = Sunday … 6 = Saturday). */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const MENU_COLORS = ["#FFB4AA", "#7AA7FF", "#5BD69A", "#F06A6A", "#F2B84B", "#C38CFF", "#4FD1C5", "#FF8FB1"];

/** Distinct hues for price-rule blocks in the weekly calendar. */
export const RULE_COLORS = ["#FFB4AA", "#7AA7FF", "#5BD69A", "#C38CFF", "#F2B84B", "#4FD1C5", "#FF8FB1", "#F06A6A"];

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;
