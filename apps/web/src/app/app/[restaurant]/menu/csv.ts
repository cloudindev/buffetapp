import { z } from "zod";
import { ALLERGEN_CODES, TAG_CODES } from "@/components/icons/allergen-icons";
import { centsToInput, parseMoney } from "@/lib/money";
import type { CategoryRow, ProductRow } from "./types";

/** CSV contract for carta import/export (shared by the client preview and the server import). */
export const CSV_COLUMNS = [
  "number",
  "category",
  "name_es",
  "name_en",
  "name_fr",
  "name_de",
  "name_zh",
  "description_es",
  "description_en",
  "description_fr",
  "description_de",
  "description_zh",
  "allergens",
  "tags",
  "units",
  "price",
  "counts_as_dishes",
  "mixed",
  "active",
] as const;

export type CsvColumn = (typeof CSV_COLUMNS)[number];
export type CsvRecord = Partial<Record<CsvColumn, string>>;

export const CSV_MAX_ROWS = 2000;

const TRUE = new Set(["1", "true", "si", "sí", "s", "yes", "y", "x", "verdadero"]);
const FALSE = new Set(["0", "false", "no", "n", "falso", ""]);

const text = (max: number) =>
  z
    .string()
    .optional()
    .transform((v, ctx) => {
      const s = (v ?? "").trim();
      if (s.length > max) {
        ctx.addIssue({ code: "custom", message: `Máximo ${max} caracteres` });
        return z.NEVER;
      }
      return s;
    });

const bool = (fallback: boolean) =>
  z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (v == null || v.trim() === "") return fallback;
      const s = v.trim().toLowerCase();
      if (TRUE.has(s)) return true;
      if (FALSE.has(s)) return false;
      ctx.addIssue({ code: "custom", message: `Valor «${v}» no válido (usa 1/0 o sí/no)` });
      return z.NEVER;
    });

const codes = (allowed: readonly string[], what: string) =>
  z
    .string()
    .optional()
    .transform((v, ctx) => {
      const list = (v ?? "")
        .split(/[|,]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const bad = list.filter((c) => !allowed.includes(c));
      if (bad.length) {
        ctx.addIssue({ code: "custom", message: `${what} desconocido: ${bad.join(", ")}` });
        return z.NEVER;
      }
      return [...new Set(list)];
    });

export const csvRowSchema = z.object({
  number: z
    .string()
    .optional()
    .transform((v, ctx) => {
      const s = (v ?? "").trim();
      if (!s) return null;
      if (!/^\d{1,5}$/.test(s)) {
        ctx.addIssue({ code: "custom", message: `Número «${s}» no válido` });
        return z.NEVER;
      }
      return Number(s);
    }),
  category: z.string({ error: "Falta la categoría" }).trim().min(1, "Falta la categoría").max(60, "Categoría demasiado larga"),
  name_es: z.string({ error: "Falta el nombre en español" }).trim().min(1, "Falta el nombre en español").max(120, "Nombre demasiado largo"),
  name_en: text(120),
  name_fr: text(120),
  name_de: text(120),
  name_zh: text(120),
  description_es: text(600),
  description_en: text(600),
  description_fr: text(600),
  description_de: text(600),
  description_zh: text(600),
  allergens: codes(ALLERGEN_CODES, "Alérgeno"),
  tags: codes(TAG_CODES, "Etiqueta"),
  units: text(40),
  price: z
    .string()
    .optional()
    .transform((v, ctx) => {
      const s = (v ?? "").trim();
      if (!s) return null;
      try {
        const c = parseMoney(s);
        if (c < 0 || c > 1_000_000) throw new Error();
        return c;
      } catch {
        ctx.addIssue({ code: "custom", message: `Precio «${s}» no válido (ej. 2,50)` });
        return z.NEVER;
      }
    }),
  counts_as_dishes: z
    .string()
    .optional()
    .transform((v, ctx) => {
      const s = (v ?? "").trim();
      if (!s) return 1;
      if (!/^\d{1,2}$/.test(s) || Number(s) > 20) {
        ctx.addIssue({ code: "custom", message: `Platos «${s}» no válido (0–20)` });
        return z.NEVER;
      }
      return Number(s);
    }),
  mixed: bool(false),
  active: bool(true),
});

export type CsvProduct = z.output<typeof csvRowSchema>;
export type CsvRowError = { row: number; message: string };

/** Normalizes header names (case, spaces, BOM) so hand-made spreadsheets still match. */
export function normalizeHeader(h: string) {
  return h.replace(/^﻿/, "").trim().toLowerCase().replace(/\s+/g, "_");
}

/** Validates raw CSV records. `row` numbers are 1-based spreadsheet rows (header = row 1). */
export function validateCsv(records: CsvRecord[]) {
  const valid: { row: number; data: CsvProduct }[] = [];
  const errors: CsvRowError[] = [];
  records.forEach((rec, i) => {
    const r = csvRowSchema.safeParse(rec);
    if (r.success) valid.push({ row: i + 2, data: r.data });
    else errors.push({ row: i + 2, message: r.error.issues.map((x) => (x.path.length ? `${x.path.join(".")}: ${x.message}` : x.message)).join(" · ") });
  });
  return { valid, errors };
}

const fmtBool = (b: boolean) => (b ? "1" : "0");

export function productsToCsvRows(products: ProductRow[], categories: CategoryRow[]): Record<CsvColumn, string>[] {
  const cats = new Map(categories.map((c) => [c.id, c]));
  const order = new Map(categories.map((c, i) => [c.id, i]));
  return [...products]
    .sort((a, b) => (order.get(a.categoryId) ?? 0) - (order.get(b.categoryId) ?? 0) || a.sortOrder - b.sortOrder || (a.number ?? 0) - (b.number ?? 0))
    .map((p) => ({
      number: p.number == null ? "" : String(p.number),
      category: cats.get(p.categoryId)?.name.es ?? "",
      name_es: p.name.es,
      name_en: p.name.en,
      name_fr: p.name.fr,
      name_de: p.name.de,
      name_zh: p.name.zh,
      description_es: p.description.es,
      description_en: p.description.en,
      description_fr: p.description.fr,
      description_de: p.description.de,
      description_zh: p.description.zh,
      allergens: p.allergens.join("|"),
      tags: p.tags.join("|"),
      units: p.unitsLabel ?? "",
      price: centsToInput(p.aLaCartePrice),
      counts_as_dishes: String(p.countsAsDishes),
      mixed: fmtBool(p.isMixed),
      active: fmtBool(p.active),
    }));
}
