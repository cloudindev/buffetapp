/**
 * Menu composition: how each product is offered within a buffet menu
 * (included, supplement, à la carte, not available) and the effective rules.
 * Pure functions — shared by server (source of truth) and client (live hints).
 */

export type CategoryKind = "FOOD" | "DRINK" | "DESSERT";
export type MenuType = "UNLIMITED_ROUNDS" | "FIXED_QUOTA" | "TAKEAWAY";
export type MenuProductMode = "INCLUDED" | "SUPPLEMENT" | "NOT_AVAILABLE";
export type PriceMode = "INCLUDED" | "SUPPLEMENT" | "A_LA_CARTE";

export type ProductInfo = {
  id: string;
  number: number | null;
  name: string;
  categoryId: string;
  categoryKind: CategoryKind;
  countsAsDishes: number;
  aLaCartePrice: number | null;
  isMixed: boolean;
  soldOut: boolean;
  active: boolean;
};

export type MenuProductOverride = {
  mode: MenuProductMode;
  supplementPrice: number | null;
  maxPerPersonPerRound: number | null;
  maxPerSession: number | null;
};

export type MenuCategoryOverride = {
  mode: MenuProductMode;
  quotaPerPerson: number | null;
  countsForLimit: boolean | null;
};

export type QuotaGroup = {
  key: string;
  label: string;
  perPerson: number;
  categoryIds?: string[];
  kinds?: CategoryKind[];
};

export type EffectiveRules = {
  maxDishesPerPersonPerRound: number | null;
  roundIntervalMinutes: number;
  intervalStartsOn: "SENT" | "SERVED";
  maxRounds: number | null;
  maxSessionMinutes: number | null;
  childrenCountForLimit: boolean;
  infantsCountForLimit: boolean;
  drinksCountForLimit: boolean;
  dessertsCountForLimit: boolean;
  wastePolicyText: string | null;
  quotas: QuotaGroup[];
};

export type MenuConfig = {
  id: string;
  type: MenuType;
  includesDrinks: boolean;
  includesDessert: boolean;
  excludeMixed: boolean;
  defaultMode: MenuProductMode;
  products: Record<string, MenuProductOverride>;
  categories: Record<string, MenuCategoryOverride>;
  rules: EffectiveRules;
};

export type RestaurantRulesInput = {
  maxDishesPerPersonPerRound: number;
  roundIntervalMinutes: number;
  intervalStartsOn: "SENT" | "SERVED";
  maxRounds: number | null;
  maxSessionMinutes: number | null;
  childrenCountForLimit: boolean;
  infantsCountForLimit: boolean;
  drinksCountForLimit: boolean;
  dessertsCountForLimit: boolean;
  wastePolicyText: string | null;
};

export type MenuRulesInput = Partial<{
  [K in keyof RestaurantRulesInput]: RestaurantRulesInput[K] | null;
}> & { extra?: unknown };

/** Suggested waste notice, offered when a manager turns the notice on. */
export const WASTE_POLICY_DEFAULT = "Pide lo que vayas a comer: la comida que sobre en la mesa podrá cobrarse a precio de carta.";

export const DEFAULT_RESTAURANT_RULES: RestaurantRulesInput = {
  maxDishesPerPersonPerRound: 4,
  roundIntervalMinutes: 8,
  intervalStartsOn: "SENT",
  maxRounds: null,
  maxSessionMinutes: null,
  childrenCountForLimit: true,
  infantsCountForLimit: false,
  drinksCountForLimit: false,
  dessertsCountForLimit: false,
  wastePolicyText: null,
};

function parseQuotas(extra: unknown): QuotaGroup[] {
  if (!extra || typeof extra !== "object") return [];
  const q = (extra as { quotas?: unknown }).quotas;
  if (!Array.isArray(q)) return [];
  return q.filter(
    (g): g is QuotaGroup =>
      !!g && typeof g === "object" && typeof (g as QuotaGroup).perPerson === "number" && typeof (g as QuotaGroup).key === "string",
  );
}

/** Menu rules inherit from restaurant rules field by field (null = inherit). */
export function effectiveRules(
  restaurant: RestaurantRulesInput | null | undefined,
  menu: MenuRulesInput | null | undefined,
  categories: Record<string, MenuCategoryOverride> = {},
): EffectiveRules {
  const base = { ...DEFAULT_RESTAURANT_RULES, ...(restaurant ?? {}) };
  const pick = <K extends keyof RestaurantRulesInput>(k: K): RestaurantRulesInput[K] => {
    const v = menu?.[k];
    return (v === null || v === undefined ? base[k] : v) as RestaurantRulesInput[K];
  };
  const quotas = parseQuotas(menu?.extra);
  for (const [categoryId, c] of Object.entries(categories)) {
    if (c.quotaPerPerson != null && c.mode !== "NOT_AVAILABLE") {
      quotas.push({ key: `cat:${categoryId}`, label: "", perPerson: c.quotaPerPerson, categoryIds: [categoryId] });
    }
  }
  return {
    maxDishesPerPersonPerRound: pick("maxDishesPerPersonPerRound"),
    roundIntervalMinutes: pick("roundIntervalMinutes"),
    intervalStartsOn: pick("intervalStartsOn"),
    maxRounds: pick("maxRounds"),
    maxSessionMinutes: pick("maxSessionMinutes"),
    childrenCountForLimit: pick("childrenCountForLimit"),
    infantsCountForLimit: pick("infantsCountForLimit"),
    drinksCountForLimit: pick("drinksCountForLimit"),
    dessertsCountForLimit: pick("dessertsCountForLimit"),
    wastePolicyText: pick("wastePolicyText"),
    quotas,
  };
}

export type ResolvedOffer =
  | { available: false; reason: "NOT_IN_MENU" | "SOLD_OUT" | "INACTIVE" | "NO_PRICE" }
  | { available: true; priceMode: PriceMode; unitPrice: number };

/**
 * How a product is offered in a menu. Never returns "0 €" semantics for the UI:
 * INCLUDED shows "Incluido", SUPPLEMENT shows "+x,xx €", A_LA_CARTE shows the price.
 */
export function resolveOffer(menu: MenuConfig, p: ProductInfo, opts: { ignoreSoldOut?: boolean } = {}): ResolvedOffer {
  if (!p.active) return { available: false, reason: "INACTIVE" };
  if (menu.excludeMixed && p.isMixed) return { available: false, reason: "NOT_IN_MENU" };
  const mp = menu.products[p.id];
  const cr = menu.categories[p.categoryId];
  let mode: MenuProductMode | "A_LA_CARTE";
  let supplement: number | null = null;
  if (mp) {
    mode = mp.mode;
    supplement = mp.supplementPrice;
  } else if (cr) {
    mode = cr.mode;
  } else if (p.categoryKind === "DRINK") {
    mode = menu.includesDrinks ? "INCLUDED" : "A_LA_CARTE";
  } else if (p.categoryKind === "DESSERT") {
    mode = menu.includesDessert ? "INCLUDED" : "A_LA_CARTE";
  } else {
    mode = menu.defaultMode;
  }
  // Non-food in a menu that doesn't include it but marked INCLUDED by category is honoured as-is.
  if (mode === "NOT_AVAILABLE") return { available: false, reason: "NOT_IN_MENU" };
  if (!opts.ignoreSoldOut && p.soldOut) return { available: false, reason: "SOLD_OUT" };
  if (mode === "INCLUDED") return { available: true, priceMode: "INCLUDED", unitPrice: 0 };
  if (mode === "SUPPLEMENT") {
    const price = supplement ?? p.aLaCartePrice;
    if (price == null) return { available: false, reason: "NO_PRICE" };
    return { available: true, priceMode: "SUPPLEMENT", unitPrice: price };
  }
  if (p.aLaCartePrice == null) return { available: false, reason: "NO_PRICE" };
  return { available: true, priceMode: "A_LA_CARTE", unitPrice: p.aLaCartePrice };
}

/** Whether a product's dishes count towards the per-round limit. */
export function countsForLimit(menu: MenuConfig, p: Pick<ProductInfo, "categoryId" | "categoryKind">): boolean {
  const cr = menu.categories[p.categoryId];
  if (cr && cr.countsForLimit != null) return cr.countsForLimit;
  if (p.categoryKind === "DRINK") return menu.rules.drinksCountForLimit;
  if (p.categoryKind === "DESSERT") return menu.rules.dessertsCountForLimit;
  return true;
}

export function quotaApplies(q: QuotaGroup, p: Pick<ProductInfo, "categoryId" | "categoryKind">): boolean {
  if (q.categoryIds?.length && q.categoryIds.includes(p.categoryId)) return true;
  if (q.kinds?.length && q.kinds.includes(p.categoryKind)) return true;
  return false;
}

/** Natural-language preview of the rules (Spanish), e.g. for the backoffice. */
export function describeRules(r: EffectiveRules): string {
  const parts: string[] = [];
  if (r.maxDishesPerPersonPerRound) {
    parts.push(
      `Máx. ${r.maxDishesPerPersonPerRound} platos por persona${
        r.roundIntervalMinutes ? ` cada ${r.roundIntervalMinutes} minutos` : " por ronda"
      }`,
    );
  } else if (r.roundIntervalMinutes) {
    parts.push(`Una ronda cada ${r.roundIntervalMinutes} minutos`);
  }
  if (r.roundIntervalMinutes) {
    parts.push(r.intervalStartsOn === "SERVED" ? "el tiempo cuenta desde que se sirve la ronda" : "el tiempo cuenta desde el envío");
  }
  if (r.maxRounds) parts.push(`máximo ${r.maxRounds} rondas`);
  if (r.maxSessionMinutes) parts.push(`duración máxima ${r.maxSessionMinutes} min`);
  const nc: string[] = [];
  if (!r.drinksCountForLimit) nc.push("las bebidas");
  if (!r.dessertsCountForLimit) nc.push("los postres");
  if (nc.length) parts.push(`${nc.join(" y ")} no cuentan`);
  if (!r.childrenCountForLimit) parts.push("los niños no suman al límite");
  if (r.infantsCountForLimit) parts.push("los bebés suman al límite");
  for (const q of r.quotas) parts.push(`${q.perPerson} × ${q.label || "unidades"} por persona`);
  const s = parts.join("; ");
  return s ? s.charAt(0).toUpperCase() + s.slice(1) + "." : "Sin límites.";
}
