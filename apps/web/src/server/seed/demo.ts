/**
 * Demo restaurant template ("Perla Sushi"). Used by the seed script and by onboarding
 * ("importar plantilla de carta demo"). Takes a Prisma client so it runs in scripts too.
 * Not "server-only" on purpose (tsx scripts); never import from client code.
 */
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@/generated/prisma/client";
import { ALLERGENS, CATEGORIES, DIETARY_TAGS, HOLIDAYS, KDS_STATIONS, PRODUCTS } from "../../../prisma/seed-data/catalog";
import { INFINITY_PRICE_RULES, INFINITY_RULES, MENU_DEL_DIA_PRICE_RULES, OPENING_HOURS, TAKEAWAY_PRICE_RULES } from "@/domain/fixtures";

export function newQrToken() {
  return randomBytes(24).toString("base64url"); // 32 chars
}

/** Global catalogs (allergens + dietary tags). Idempotent. */
export async function seedGlobals(db: PrismaClient) {
  for (const a of ALLERGENS) {
    await db.allergen.upsert({ where: { code: a.code }, create: { code: a.code, nameI18n: a.name, icon: a.icon, sortOrder: a.sortOrder }, update: { nameI18n: a.name, icon: a.icon, sortOrder: a.sortOrder } });
  }
  for (const t of DIETARY_TAGS) {
    await db.dietaryTag.upsert({ where: { code: t.code }, create: { code: t.code, nameI18n: t.name, icon: t.icon, sortOrder: t.sortOrder }, update: { nameI18n: t.name, icon: t.icon, sortOrder: t.sortOrder } });
  }
}

export type CatalogImporter = (productNumber: number) => Promise<{ images: { thumb: string; card: string; full: string }; blurhash: string } | null>;

/** Imports stations, categories, products and the three demo buffet menus into a restaurant. */
export async function importDemoCatalog(db: PrismaClient, restaurantId: string, opts: { images?: CatalogImporter } = {}) {
  const stationIds: Record<string, string> = {};
  for (const s of KDS_STATIONS) {
    const st = await db.kdsStation.create({ data: { restaurantId, name: s.name, color: s.color, sortOrder: s.sortOrder } });
    stationIds[s.key] = st.id;
  }
  const catIds: Record<string, string> = {};
  for (const [i, c] of CATEGORIES.entries()) {
    const cat = await db.category.create({ data: { restaurantId, kind: c.kind, nameI18n: c.name, icon: c.icon, sortOrder: i, kdsStationId: stationIds[c.station] } });
    catIds[c.key] = cat.id;
  }
  const productIdsByNumber: Record<number, string> = {};
  const productIdsByName: Record<string, string> = {};
  for (const [i, p] of PRODUCTS.entries()) {
    const img = p.number != null && opts.images ? await opts.images(p.number) : null;
    const created = await db.product.create({
      data: {
        restaurantId,
        categoryId: catIds[p.categoryKey],
        number: p.number,
        nameI18n: p.name,
        descriptionI18n: p.description,
        allergens: p.allergens,
        tags: p.tags,
        unitsLabel: p.unitsLabel ?? null,
        aLaCartePrice: p.aLaCartePrice ?? null,
        countsAsDishes: p.countsAsDishes ?? 1,
        isMixed: p.isMixed ?? false,
        sortOrder: i,
        imageUrl: img?.images.card ?? null,
        images: img?.images ?? undefined,
        blurhash: img?.blurhash ?? null,
      },
    });
    if (p.number != null) productIdsByNumber[p.number] = created.id;
    productIdsByName[p.name.es] = created.id;
  }

  await db.restaurantRules.upsert({
    where: { restaurantId },
    create: { restaurantId, ...INFINITY_RULES },
    update: { ...INFINITY_RULES },
  });

  // Infinity · All you can eat
  const infinity = await db.buffetMenu.create({
    data: {
      restaurantId,
      name: "Infinity · All you can eat",
      nameI18n: { es: "Infinity · All you can eat", en: "Infinity · All you can eat", fr: "Infinity · À volonté", de: "Infinity · All you can eat", zh: "Infinity · 无限畅吃" },
      type: "UNLIMITED_ROUNDS",
      description: "Buffet libre por rondas. No incluye bebida ni postre.",
      color: "#FFB4AA",
      sortOrder: 0,
      priceRules: { create: INFINITY_PRICE_RULES.map((r) => ({ ...r, includeHolidayEve: r.includeHolidayEve ?? false })) },
      rules: { create: {} },
    },
  });
  const toro = productIdsByName["Nigiri de toro"];
  const ostra = productIdsByName["Ostra con ponzu"];
  await db.menuProduct.createMany({
    data: [
      { menuId: infinity.id, productId: toro, mode: "SUPPLEMENT", supplementPrice: 350 },
      { menuId: infinity.id, productId: ostra, mode: "SUPPLEMENT", supplementPrice: 200, maxPerPersonPerRound: 2 },
    ],
  });

  // Menú del día: 4 platos + 1 bebida + café
  const drinkCats = ["refrescos", "cervezas", "vinos", "aguas"].map((k) => catIds[k]);
  const delDia = await db.buffetMenu.create({
    data: {
      restaurantId,
      name: "Menú del día",
      nameI18n: { es: "Menú del día", en: "Set lunch menu", fr: "Menu du jour", de: "Tagesmenü", zh: "今日套餐" },
      type: "FIXED_QUOTA",
      description: "4 platos + 1 bebida + café. De lunes a jueves a mediodía, salvo vísperas de festivo.",
      includesDrinks: true,
      excludeMixed: true,
      color: "#7AA7FF",
      sortOrder: 1,
      priceRules: { create: MENU_DEL_DIA_PRICE_RULES.map((r) => ({ ...r, includeHolidayEve: false })) },
      rules: {
        create: {
          maxDishesPerPersonPerRound: null,
          roundIntervalMinutes: 0,
          extra: {
            quotas: [
              { key: "dishes", label: "Platos", perPerson: 4, kinds: ["FOOD"] },
              { key: "drink", label: "Bebida", perPerson: 1, categoryIds: drinkCats },
              { key: "coffee", label: "Café", perPerson: 1, categoryIds: [catIds.cafes] },
            ],
          },
        },
      },
    },
  });
  await db.menuProduct.createMany({
    data: [toro, ostra].map((productId) => ({ menuId: delDia.id, productId, mode: "NOT_AVAILABLE" as const })),
  });

  // Takeaway: 7 platos variados, sin mixtos
  await db.buffetMenu.create({
    data: {
      restaurantId,
      name: "Takeaway",
      nameI18n: { es: "Takeaway", en: "Takeaway", fr: "À emporter", de: "Zum Mitnehmen", zh: "外带" },
      type: "TAKEAWAY",
      description: "7 platos variados para llevar. No incluye combinados.",
      excludeMixed: true,
      color: "#5BD69A",
      sortOrder: 2,
      priceRules: { create: TAKEAWAY_PRICE_RULES.map((r) => ({ ...r, includeHolidayEve: false })) },
      rules: {
        create: {
          maxDishesPerPersonPerRound: null,
          roundIntervalMinutes: 0,
          extra: { quotas: [{ key: "dishes", label: "Platos", perPerson: 7, kinds: ["FOOD"] }] },
        },
      },
      products: { create: [toro, ostra].map((productId) => ({ productId, mode: "NOT_AVAILABLE" as const })) },
    },
  });

  return { stationIds, catIds, productIdsByNumber, menus: { infinity: infinity.id, delDia: delDia.id } };
}

export async function importHolidays(db: PrismaClient, restaurantId: string) {
  await db.holiday.createMany({ data: HOLIDAYS.map((h) => ({ restaurantId, date: h.date, name: h.name, scope: h.scope })), skipDuplicates: true });
}

export async function createTables(db: PrismaClient, restaurantId: string, zoneId: string | null, prefix: string, from: number, to: number, opts: { seats?: number; cols?: number; startY?: number } = {}) {
  const cols = opts.cols ?? 6;
  for (let n = from; n <= to; n++) {
    const i = n - from;
    await db.table.create({
      data: {
        restaurantId,
        zoneId,
        prefix,
        number: n,
        code: `${prefix}${n}`,
        seats: opts.seats ?? 4,
        qrToken: newQrToken(),
        posX: 40 + (i % cols) * 140,
        posY: (opts.startY ?? 40) + Math.floor(i / cols) * 130,
        shape: n % 5 === 0 ? "ROUND" : n % 3 === 0 ? "RECT" : "SQUARE",
      },
    });
  }
}

/** Marketing photos reused as product photos for a few dishes. */
export function demoImageImporter(processImage: (buf: Buffer, opts: { prefix: string }) => Promise<{ images: { thumb: string; card: string; full: string }; blurhash: string }>, restaurantId: string): CatalogImporter {
  const map: Record<number, string> = { 91: "hero-sushi.jpg", 193: "nigiri.jpg", 201: "nigiri.jpg", 64: "tataki-salmon.jpg" };
  const cache = new Map<string, Promise<{ images: { thumb: string; card: string; full: string }; blurhash: string }>>();
  return async (n) => {
    const file = map[n];
    if (!file) return null;
    if (!cache.has(file)) {
      cache.set(
        file,
        readFile(path.join(process.cwd(), "public", "marketing", file)).then((buf) => processImage(buf, { prefix: `r/${restaurantId}/products` })),
      );
    }
    try {
      return await cache.get(file)!;
    } catch {
      return null;
    }
  };
}

export { OPENING_HOURS };
