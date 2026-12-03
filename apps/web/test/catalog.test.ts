import { describe, expect, it } from "vitest";
import {
  ALLERGEN_CODES,
  ALLERGENS,
  CATEGORIES,
  DIETARY_TAGS,
  HOLIDAYS,
  KDS_STATIONS,
  PRODUCTS,
  TAG_CODES,
  productCount,
  type CategorySeed,
  type ProductSeed,
} from "../prisma/seed-data/catalog";

const categoryByKey = new Map(CATEGORIES.map((c) => [c.key, c]));
const ranged = CATEGORIES.filter((c): c is CategorySeed & { range: [number, number] } => !!c.range);

/** The narrowest category range containing `n` (handles Onigiri nested inside Carpaccio y Tataki). */
function owningCategory(n: number): string | undefined {
  return ranged
    .filter((c) => n >= c.range[0] && n <= c.range[1])
    .sort((a, b) => a.range[1] - a.range[0] - (b.range[1] - b.range[0]))[0]?.key;
}

const kindOf = (p: ProductSeed) => categoryByKey.get(p.categoryKey)?.kind;
const byName = (es: string) => PRODUCTS.find((p) => p.name.es === es);

describe("seed catalog", () => {
  it("has the 14 EU allergens and 8 dietary tags with full translations", () => {
    expect(ALLERGENS).toHaveLength(14);
    expect(new Set(ALLERGENS.map((a) => a.code))).toEqual(new Set(ALLERGEN_CODES));
    expect(DIETARY_TAGS.map((t) => t.code)).toEqual([...TAG_CODES]);
    expect(DIETARY_TAGS.find((t) => t.code === "spicy_1")?.name.es).toBe("Picante");
    for (const x of [...ALLERGENS, ...DIETARY_TAGS]) {
      for (const lang of ["es", "en", "fr", "de"] as const) expect(x.name[lang]).toBeTruthy();
    }
  });

  it("has 3 KDS stations and every category points to one", () => {
    const keys = new Set(KDS_STATIONS.map((s) => s.key));
    expect(keys).toEqual(new Set(["sushi", "hot", "bar"]));
    for (const c of CATEGORIES) expect(keys.has(c.station)).toBe(true);
  });

  it("every product belongs to an existing category", () => {
    for (const p of PRODUCTS) expect(categoryByKey.has(p.categoryKey), p.name.es).toBe(true);
  });

  it("every numbered product sits inside its own category range (Carpaccio/Onigiri split respected)", () => {
    for (const p of PRODUCTS) {
      const cat = categoryByKey.get(p.categoryKey)!;
      if (cat.kind === "FOOD") {
        expect(p.number, p.name.es).not.toBeNull();
        expect(cat.range, cat.key).toBeDefined();
        const [lo, hi] = cat.range!;
        expect(p.number!, p.name.es).toBeGreaterThanOrEqual(lo);
        expect(p.number!, p.name.es).toBeLessThanOrEqual(hi);
        expect(owningCategory(p.number!), `${p.number} ${p.name.es}`).toBe(cat.key);
      } else {
        expect(p.number, p.name.es).toBeNull();
      }
    }
  });

  it("product numbers are unique across the catalog", () => {
    const numbers = PRODUCTS.map((p) => p.number).filter((n): n is number => n !== null);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it("has enough products in every category", () => {
    const counts = productCount();
    expect(counts.food).toBeGreaterThanOrEqual(90);
    expect(counts.drinks).toBeGreaterThanOrEqual(18);
    expect(counts.desserts).toBeGreaterThanOrEqual(8);
    for (const c of CATEGORIES) {
      expect(PRODUCTS.filter((p) => p.categoryKey === c.key).length, c.key).toBeGreaterThanOrEqual(2);
    }
  });

  it("every drink and dessert has an à la carte price", () => {
    for (const p of PRODUCTS.filter((p) => kindOf(p) !== "FOOD")) {
      expect(p.aLaCartePrice, p.name.es).toBeTypeOf("number");
      expect(Number.isInteger(p.aLaCartePrice), p.name.es).toBe(true);
      expect(p.aLaCartePrice!, p.name.es).toBeGreaterThan(0);
    }
  });

  it("allergen and tag codes are valid and consistent", () => {
    const allergenCodes = new Set<string>(ALLERGEN_CODES);
    const tagCodes = new Set<string>(TAG_CODES);
    const animal = ["fish", "crustaceans", "molluscs", "eggs", "milk"];
    for (const p of PRODUCTS) {
      for (const a of p.allergens) expect(allergenCodes.has(a), `${p.name.es}: ${a}`).toBe(true);
      for (const t of p.tags) expect(tagCodes.has(t), `${p.name.es}: ${t}`).toBe(true);
      expect(new Set(p.allergens).size, p.name.es).toBe(p.allergens.length);
      if (p.tags.includes("gluten_free")) expect(p.allergens, p.name.es).not.toContain("gluten");
      if (p.tags.includes("vegan")) {
        for (const a of animal) expect(p.allergens, p.name.es).not.toContain(a);
      }
      if (p.tags.includes("vegetarian")) {
        for (const a of ["fish", "crustaceans", "molluscs"]) expect(p.allergens, p.name.es).not.toContain(a);
      }
      for (const lang of ["es", "en", "fr", "de"] as const) {
        expect(p.name[lang], p.name.es).toBeTruthy();
        expect(p.description[lang], p.name.es).toBeTruthy();
      }
    }
  });

  it("contains the required signature products", () => {
    expect(byName("Ura sake")?.number).toBe(91);
    const toro = byName("Nigiri de toro");
    expect(toro?.categoryKey).toBe("nigiri");
    expect(toro?.tags).toContain("recommended");
    const ostra = PRODUCTS.find((p) => p.name.es.startsWith("Ostra"));
    expect(ostra?.categoryKey).toBe("especiales");
    expect(ostra?.allergens).toContain("molluscs");
  });

  it("has at least 3 mixed platters counting as 2 dishes", () => {
    const mixed = PRODUCTS.filter((p) => p.isMixed);
    expect(mixed.length).toBeGreaterThanOrEqual(3);
    for (const p of mixed) expect(p.countsAsDishes, p.name.es).toBe(2);
  });

  it("holidays are valid, unique dates in 2026–2027", () => {
    const dates = HOLIDAYS.map((h) => h.date);
    expect(new Set(dates).size).toBe(dates.length);
    for (const h of HOLIDAYS) {
      expect(h.date).toMatch(/^202[67]-\d{2}-\d{2}$/);
      expect(new Date(`${h.date}T00:00:00Z`).toISOString().slice(0, 10)).toBe(h.date);
    }
    expect(dates).toContain("2026-04-03"); // Viernes Santo 2026
    expect(dates).toContain("2027-03-26"); // Viernes Santo 2027
  });
});
