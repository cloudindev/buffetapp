import { z } from "zod";
import { ALLERGEN_CODES, TAG_CODES } from "@/components/icons/allergen-icons";
import { centsToInput, parseMoney } from "@/lib/money";
import type { CategoryRow, MenuT, ProductRow } from "./types";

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

const text = (t: MenuT, max: number) =>
  z
    .string()
    .optional()
    .transform((v, ctx) => {
      const s = (v ?? "").trim();
      if (s.length > max) {
        ctx.addIssue({ code: "custom", message: t("csvRow.tooLong", { max }) });
        return z.NEVER;
      }
      return s;
    });

const bool = (t: MenuT, fallback: boolean) =>
  z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (v == null || v.trim() === "") return fallback;
      const s = v.trim().toLowerCase();
      if (TRUE.has(s)) return true;
      if (FALSE.has(s)) return false;
      ctx.addIssue({ code: "custom", message: t("csvRow.badBool", { value: v }) });
      return z.NEVER;
    });

const codes = (allowed: readonly string[], unknown: (codes: string) => string) =>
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
        ctx.addIssue({ code: "custom", message: unknown(bad.join(", ")) });
        return z.NEVER;
      }
      return [...new Set(list)];
    });

/** Row schema with messages in the panel language (`t` = `admin.menu` translator). */
export const makeCsvRowSchema = (t: MenuT) =>
  z.object({
  number: z
    .string()
    .optional()
    .transform((v, ctx) => {
      const s = (v ?? "").trim();
      if (!s) return null;
      if (!/^\d{1,5}$/.test(s)) {
        ctx.addIssue({ code: "custom", message: t("csvRow.badNumber", { value: s }) });
        return z.NEVER;
      }
      return Number(s);
    }),
  category: z.string({ error: t("csvRow.missingCategory") }).trim().min(1, t("csvRow.missingCategory")).max(60, t("csvRow.categoryTooLong")),
  name_es: z.string({ error: t("csvRow.missingName") }).trim().min(1, t("csvRow.missingName")).max(120, t("csvRow.nameTooLong")),
  name_en: text(t, 120),
  name_fr: text(t, 120),
  name_de: text(t, 120),
  name_zh: text(t, 120),
  description_es: text(t, 600),
  description_en: text(t, 600),
  description_fr: text(t, 600),
  description_de: text(t, 600),
  description_zh: text(t, 600),
  allergens: codes(ALLERGEN_CODES, (c) => t("csvRow.unknownAllergen", { codes: c })),
  tags: codes(TAG_CODES, (c) => t("csvRow.unknownTag", { codes: c })),
  units: text(t, 40),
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
        ctx.addIssue({ code: "custom", message: t("csvRow.badPrice", { value: s }) });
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
        ctx.addIssue({ code: "custom", message: t("csvRow.badDishes", { value: s }) });
        return z.NEVER;
      }
      return Number(s);
    }),
  mixed: bool(t, false),
  active: bool(t, true),
});

export type CsvProduct = z.output<ReturnType<typeof makeCsvRowSchema>>;
export type CsvRowError = { row: number; message: string };

/** Normalizes header names (case, spaces, BOM) so hand-made spreadsheets still match. */
export function normalizeHeader(h: string) {
  return h.replace(/^﻿/, "").trim().toLowerCase().replace(/\s+/g, "_");
}

/** Validates raw CSV records. `row` numbers are 1-based spreadsheet rows (header = row 1). */
export function validateCsv(records: CsvRecord[], t: MenuT) {
  const schema = makeCsvRowSchema(t);
  const valid: { row: number; data: CsvProduct }[] = [];
  const errors: CsvRowError[] = [];
  records.forEach((rec, i) => {
    const r = schema.safeParse(rec);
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
