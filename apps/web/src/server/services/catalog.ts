import "server-only";
import { unstable_cache, revalidateTag } from "next/cache";
import { prisma } from "../db";
import { countsForLimit, effectiveRules, resolveOffer, type MenuConfig, type ProductInfo } from "@/domain/menu";
import { tr } from "@/i18n/config";

export const catalogTag = (restaurantId: string) => `catalog:${restaurantId}`;

/** Invalidate cached catalog/menu config after any change in carta, menus or rules. */
export function invalidateCatalog(restaurantId: string) {
  try {
    revalidateTag(catalogTag(restaurantId), { expire: 0 });
  } catch {
    /* outside request scope (seed/tests) */
  }
  // Guests/kiosks refetch their catalog (sold-out, new dishes, prices) in real time.
  import("../realtime")
    .then(({ publishMany }) => publishMany([[`menu:${restaurantId}`, { type: "menu.changed" }]]))
    .catch(() => {});
}

async function loadRaw(restaurantId: string) {
  const [restaurant, categories, products, menus, rules, allergens, tags] = await Promise.all([
    prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId } }),
    prisma.category.findMany({ where: { restaurantId }, orderBy: [{ sortOrder: "asc" }] }),
    prisma.product.findMany({ where: { restaurantId }, orderBy: [{ sortOrder: "asc" }, { number: "asc" }] }),
    prisma.buffetMenu.findMany({
      where: { restaurantId },
      include: { products: true, categoryRules: true, rules: true, priceRules: { orderBy: { priority: "desc" } } },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.restaurantRules.findUnique({ where: { restaurantId } }),
    prisma.allergen.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.dietaryTag.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  return { restaurant, categories, products, menus, rules, allergens, tags };
}

/** Cached raw catalog (Next data cache, revalidated by tag on change). Dates are serialized. */
export const getCatalogRaw = (restaurantId: string) =>
  unstable_cache(() => loadRaw(restaurantId), ["catalog-raw", restaurantId], { tags: [catalogTag(restaurantId)], revalidate: 300 })();

export type CatalogRaw = Awaited<ReturnType<typeof loadRaw>>;

export function toProductInfo(p: CatalogRaw["products"][number], cats: Map<string, CatalogRaw["categories"][number]>, locale = "es"): ProductInfo {
  const c = cats.get(p.categoryId);
  return {
    id: p.id,
    number: p.number,
    name: tr(p.nameI18n, locale),
    categoryId: p.categoryId,
    categoryKind: c?.kind ?? "FOOD",
    countsAsDishes: p.countsAsDishes,
    aLaCartePrice: p.aLaCartePrice,
    isMixed: p.isMixed,
    soldOut: p.soldOut,
    active: p.active && (c?.active ?? true),
  };
}

export function buildMenuConfig(raw: CatalogRaw, menuId: string): MenuConfig {
  const m = raw.menus.find((x) => x.id === menuId);
  if (!m) throw new Error("Menu not found");
  const categories = Object.fromEntries(
    m.categoryRules.map((c) => [c.categoryId, { mode: c.mode, quotaPerPerson: c.quotaPerPerson, countsForLimit: c.countsForLimit }]),
  );
  const labelFor = (catId: string) => tr(raw.categories.find((c) => c.id === catId)?.nameI18n, "es");
  const rules = effectiveRules(raw.rules ?? undefined, m.rules ?? undefined, categories);
  for (const q of rules.quotas) if (!q.label && q.categoryIds?.[0]) q.label = labelFor(q.categoryIds[0]);
  return {
    id: m.id,
    type: m.type,
    includesDrinks: m.includesDrinks,
    includesDessert: m.includesDessert,
    excludeMixed: m.excludeMixed,
    defaultMode: m.defaultMode,
    products: Object.fromEntries(
      m.products.map((p) => [p.productId, { mode: p.mode, supplementPrice: p.supplementPrice, maxPerPersonPerRound: p.maxPerPersonPerRound, maxPerSession: p.maxPerSession }]),
    ),
    categories,
    rules,
  };
}

export function productInfoMap(raw: CatalogRaw, locale = "es") {
  const cats = new Map(raw.categories.map((c) => [c.id, c]));
  return Object.fromEntries(raw.products.map((p) => [p.id, toProductInfo(p, cats, locale)])) as Record<string, ProductInfo>;
}

/** Live (uncached) products map for the round validation — sold-out must be fresh. */
export async function liveProductInfo(restaurantId: string, productIds: string[]) {
  const products = await prisma.product.findMany({ where: { restaurantId, id: { in: productIds } }, include: { category: true } });
  const cats = new Map(products.map((p) => [p.category.id, p.category]));
  return Object.fromEntries(products.map((p) => [p.id, toProductInfo(p, cats as never)])) as Record<string, ProductInfo>;
}

export type GuestProduct = {
  id: string;
  number: number | null;
  name: string;
  description: string;
  imageUrl: string | null;
  images: { thumb?: string; card?: string; full?: string } | null;
  blurhash: string | null;
  allergens: string[];
  tags: string[];
  unitsLabel: string | null;
  categoryId: string;
  kind: "FOOD" | "DRINK" | "DESSERT";
  soldOut: boolean;
  countsAsDishes: number;
  countsForLimit: boolean;
  offer: { priceMode: "INCLUDED" | "SUPPLEMENT" | "A_LA_CARTE"; unitPrice: number } | null;
};

export type GuestCatalog = {
  categories: { id: string; name: string; icon: string | null; kind: "FOOD" | "DRINK" | "DESSERT"; productIds: string[] }[];
  products: Record<string, GuestProduct>;
  allergens: { code: string; name: string }[];
  tags: { code: string; name: string }[];
};

/** Catalog as seen by guests of a given menu, localized. Products not available in the menu are omitted. */
export async function getGuestCatalog(restaurantId: string, menuId: string, locale: string): Promise<GuestCatalog> {
  const raw = await getCatalogRaw(restaurantId);
  const menu = buildMenuConfig(raw, menuId);
  const cats = new Map(raw.categories.map((c) => [c.id, c]));
  const products: Record<string, GuestProduct> = {};
  const byCat = new Map<string, string[]>();
  for (const p of raw.products) {
    const info = toProductInfo(p, cats, locale);
    const offer = resolveOffer(menu, info, { ignoreSoldOut: true });
    if (!offer.available) continue;
    products[p.id] = {
      id: p.id,
      number: p.number,
      name: info.name,
      description: tr(p.descriptionI18n, locale),
      imageUrl: p.imageUrl,
      images: (p.images as GuestProduct["images"]) ?? null,
      blurhash: p.blurhash,
      allergens: p.allergens,
      tags: p.tags,
      unitsLabel: p.unitsLabel,
      categoryId: p.categoryId,
      kind: info.categoryKind,
      soldOut: p.soldOut,
      countsAsDishes: p.countsAsDishes,
      countsForLimit: countsForLimit(menu, info),
      offer: { priceMode: offer.priceMode, unitPrice: offer.unitPrice },
    };
    byCat.set(p.categoryId, [...(byCat.get(p.categoryId) ?? []), p.id]);
  }
  const kindOrder = { FOOD: 0, DRINK: 1, DESSERT: 2 } as const;
  const categories = raw.categories
    .filter((c) => c.active && byCat.has(c.id))
    .sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.sortOrder - b.sortOrder)
    .map((c) => ({ id: c.id, name: tr(c.nameI18n, locale), icon: c.icon, kind: c.kind, productIds: byCat.get(c.id)! }));
  return {
    categories,
    products,
    allergens: raw.allergens.map((a) => ({ code: a.code, name: tr(a.nameI18n, locale) })),
    tags: raw.tags.map((t) => ({ code: t.code, name: tr(t.nameI18n, locale) })),
  };
}
