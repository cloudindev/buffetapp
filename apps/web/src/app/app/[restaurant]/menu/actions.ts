"use server";
import { z } from "zod";
import { LOCALES } from "@/i18n/config";
import { Prisma } from "@/generated/prisma/client";
import { revalidatePath } from "next/cache";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { invalidateCatalog } from "@/server/services/catalog";
import { publishMany } from "@/server/realtime";
import { processImage, deleteObject } from "@/server/storage";
import { ALLERGEN_CODES, TAG_CODES } from "@/components/icons/allergen-icons";
import { CSV_MAX_ROWS, validateCsv, type CsvRecord, type CsvRowError } from "./csv";
import { getMenuT } from "./menu-t";
import type { MenuT } from "./types";

type R = Awaited<ReturnType<typeof restaurantAction>>;

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const i18n = (max: number, requiredEs?: string) =>
  z.object({
    es: requiredEs ? z.string().trim().min(1, requiredEs).max(max) : z.string().trim().max(max),
    en: z.string().trim().max(max).default(""),
    fr: z.string().trim().max(max).default(""),
    de: z.string().trim().max(max).default(""),
    zh: z.string().trim().max(max).default(""),
  });

/** Every carta change: refresh backoffice pages, drop the guest catalog cache and nudge live menus. */
async function changed(r: R) {
  invalidateCatalog(r.restaurant.id);
  revalidatePath(`/app/${r.restaurant.slug}/menu`);
  revalidatePath(`/app/${r.restaurant.slug}/allergens`);
  await publishMany([[`restaurant:${r.restaurant.id}`, { type: "menu.changed" }]]);
}

/** Removes stored image files unless another product still references them (duplicates share photos). */
async function releaseImages(r: R, p: { id: string; imageUrl: string | null; images: unknown }) {
  if (!p.imageUrl) return;
  const shared = await r.rdb.product.count({ where: { imageUrl: p.imageUrl, id: { not: p.id } } });
  if (shared) return;
  const set = (p.images ?? {}) as Record<string, string>;
  const urls = new Set([p.imageUrl, ...Object.values(set).filter((u) => typeof u === "string")]);
  await Promise.all([...urls].map((u) => deleteObject(u)));
}

// ───────────────────────────── Categories ─────────────────────────────

const makeCategoryInput = (t: MenuT) =>
  z.object({
    restaurantId: z.string(),
    id: z.string().optional(),
    kind: z.enum(["FOOD", "DRINK", "DESSERT"]),
    name: i18n(60, t("errors.nameEsRequired")),
    icon: z.string().trim().max(40).nullable().optional(),
    kdsStationId: z.string().nullable().optional(),
    active: z.boolean().default(true),
  });

export async function saveCategory(input: z.input<ReturnType<typeof makeCategoryInput>>) {
  return run(async () => {
    const t = await getMenuT();
    const d = makeCategoryInput(t).parse(input);
    const r = await restaurantAction(d.restaurantId);
    if (d.kdsStationId) await r.rdb.kdsStation.findFirstOrThrow({ where: { id: d.kdsStationId } });
    const data = { kind: d.kind, nameI18n: d.name, icon: d.icon || null, kdsStationId: d.kdsStationId || null, active: d.active };
    let id = d.id;
    if (d.id) await r.rdb.category.update({ where: { id: d.id }, data });
    else {
      const last = await r.rdb.category.aggregate({ _max: { sortOrder: true } });
      id = (await r.rdb.category.create({ data: { ...data, restaurantId: d.restaurantId, sortOrder: (last._max.sortOrder ?? -1) + 1 } })).id;
    }
    await changed(r);
    return { id: id! };
  });
}

export async function deleteCategory(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const n = await r.rdb.product.count({ where: { categoryId: id } });
    if (n > 0) throw new AppError((await getMenuT())("errors.categoryNotEmpty", { n }), "NOT_EMPTY");
    await r.rdb.category.delete({ where: { id } });
    await changed(r);
  });
}

export async function reorderCategories(restaurantId: string, ids: string[]) {
  return run(async () => {
    const list = z.array(z.string()).max(500).parse(ids);
    const r = await restaurantAction(restaurantId);
    await r.rdb.$transaction(list.map((id, i) => r.rdb.category.update({ where: { id }, data: { sortOrder: i } })));
    await changed(r);
  });
}

// ───────────────────────────── Products ─────────────────────────────

const makeProductInput = (t: MenuT) =>
  z.object({
    restaurantId: z.string(),
    id: z.string().optional(),
    categoryId: z.string().min(1, t("errors.chooseCategory")),
    number: z.number().int().min(0, t("errors.numberInvalid")).max(99999, t("errors.numberInvalid")).nullable(),
    name: i18n(120, t("errors.nameEsRequired")),
    description: i18n(600),
    unitsLabel: z.string().trim().max(40).nullable(),
    aLaCartePrice: z.number().int().min(0, t("errors.priceInvalid")).max(1_000_000, t("errors.priceInvalid")).nullable(),
    countsAsDishes: z.number().int().min(0).max(20),
    isMixed: z.boolean(),
    active: z.boolean(),
    kdsStationId: z.string().nullable(),
    allergens: z.array(z.enum(ALLERGEN_CODES)).max(14),
    tags: z.array(z.enum(TAG_CODES)).max(8),
    clearImage: z.boolean().optional(),
  });

export async function saveProduct(input: z.input<ReturnType<typeof makeProductInput>>) {
  return run(async () => {
    const t = await getMenuT();
    const d = makeProductInput(t).parse(input);
    const r = await restaurantAction(d.restaurantId);
    await r.rdb.category.findFirstOrThrow({ where: { id: d.categoryId } });
    if (d.kdsStationId) await r.rdb.kdsStation.findFirstOrThrow({ where: { id: d.kdsStationId } });
    const data = {
      categoryId: d.categoryId,
      number: d.number,
      nameI18n: d.name,
      descriptionI18n: d.description,
      unitsLabel: d.unitsLabel || null,
      aLaCartePrice: d.aLaCartePrice,
      countsAsDishes: d.countsAsDishes,
      isMixed: d.isMixed,
      active: d.active,
      kdsStationId: d.kdsStationId || null,
      allergens: [...new Set(d.allergens)],
      tags: [...new Set(d.tags)],
    };
    const nextSort = async () => ((await r.rdb.product.aggregate({ where: { categoryId: d.categoryId }, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
    let id: string;
    if (d.id) {
      const prev = await r.rdb.product.findFirstOrThrow({ where: { id: d.id } });
      const clear = d.clearImage ? { imageUrl: null, images: Prisma.DbNull, blurhash: null } : {};
      await r.rdb.product.update({
        where: { id: d.id },
        data: { ...data, ...(prev.categoryId !== d.categoryId ? { sortOrder: await nextSort() } : {}), ...clear },
      });
      if (d.clearImage) await releaseImages(r, prev);
      id = d.id;
      if (prev.active !== d.active) await publishMany([[`restaurant:${r.restaurant.id}`, { type: "product.updated", productId: id, soldOut: prev.soldOut, active: d.active }]]);
    } else {
      id = (await r.rdb.product.create({ data: { ...data, restaurantId: d.restaurantId, sortOrder: await nextSort() } })).id;
    }
    await changed(r);
    return { id };
  });
}

const cropInput = z.object({ x: z.number().min(0), y: z.number().min(0), width: z.number().positive(), height: z.number().positive() });

/** Receives the original file and the 4:3 crop rectangle (in source pixels) and attaches the processed photo. */
export async function uploadProductImage(form: FormData) {
  return run(async () => {
    const t = await getMenuT();
    const restaurantId = z.string().parse(form.get("restaurantId"));
    const productId = z.string().parse(form.get("productId"));
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new AppError(t("errors.noImage"), "BAD_FILE");
    if (!file.type.startsWith("image/")) throw new AppError(t("photo.notImage"), "BAD_FILE");
    if (file.size > MAX_IMAGE_BYTES) throw new AppError(t("photo.tooBig"), "BAD_FILE");
    const rawCrop = form.get("crop");
    const crop = rawCrop ? cropInput.parse(JSON.parse(String(rawCrop))) : null;
    const r = await restaurantAction(restaurantId);
    const prev = await r.rdb.product.findFirstOrThrow({ where: { id: productId } });
    let result: Awaited<ReturnType<typeof processImage>>;
    try {
      result = await processImage(Buffer.from(await file.arrayBuffer()), { prefix: `r/${restaurantId}/products`, crop });
    } catch {
      throw new AppError(t("errors.imageProcess"), "BAD_FILE");
    }
    await r.rdb.product.update({ where: { id: productId }, data: { images: result.images, imageUrl: result.images.card, blurhash: result.blurhash } });
    await releaseImages(r, prev);
    await changed(r);
    return { imageUrl: result.images.card };
  });
}

export async function duplicateProduct(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const p = await r.rdb.product.findFirstOrThrow({ where: { id } });
    let number: number | null = null;
    if (p.number != null) {
      const used = new Set((await r.rdb.product.findMany({ where: { number: { not: null } }, select: { number: true } })).map((x) => x.number));
      number = p.number + 1;
      while (used.has(number)) number++;
    }
    const name = p.nameI18n as Record<string, string>;
    await r.rdb.product.updateMany({ where: { categoryId: p.categoryId, sortOrder: { gt: p.sortOrder } }, data: { sortOrder: { increment: 1 } } });
    const copy = await r.rdb.product.create({
      data: {
        restaurantId,
        categoryId: p.categoryId,
        number,
        nameI18n: { ...name, es: `${name.es ?? ""} (copia)`.trim() },
        descriptionI18n: p.descriptionI18n ?? {},
        imageUrl: p.imageUrl,
        images: p.images ?? undefined,
        blurhash: p.blurhash,
        allergens: p.allergens,
        tags: p.tags,
        unitsLabel: p.unitsLabel,
        aLaCartePrice: p.aLaCartePrice,
        countsAsDishes: p.countsAsDishes,
        isMixed: p.isMixed,
        active: false,
        kdsStationId: p.kdsStationId,
        sortOrder: p.sortOrder + 1,
      },
    });
    await changed(r);
    return { id: copy.id, number };
  });
}

export async function deleteProduct(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const p = await r.rdb.product.findFirstOrThrow({ where: { id } });
    const used = await r.rdb.orderItem.count({ where: { productId: id } });
    if (used > 0) {
      await r.rdb.product.update({ where: { id }, data: { active: false } });
      await publishMany([[`restaurant:${r.restaurant.id}`, { type: "product.updated", productId: id, soldOut: p.soldOut, active: false }]]);
      await changed(r);
      return { deactivated: true };
    }
    await r.rdb.product.delete({ where: { id } });
    await releaseImages(r, p);
    await changed(r);
    return { deactivated: false };
  });
}

/** Instant "Agotado" toggle: audited and pushed live to guests, waiters and kitchen. */
export async function setSoldOut(restaurantId: string, id: string, soldOut: boolean) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const p = await r.rdb.product.findFirstOrThrow({ where: { id } });
    await r.rdb.product.update({ where: { id }, data: { soldOut } });
    await audit(r.rctx, { action: "product.sold_out", entity: "Product", entityId: id, restaurantId, data: { product: (p.nameI18n as Record<string, string>).es, number: p.number, soldOut } });
    await publishMany([[`restaurant:${restaurantId}`, { type: "product.updated", productId: id, soldOut, active: p.active }]]);
    invalidateCatalog(restaurantId);
    revalidatePath(`/app/${r.restaurant.slug}/menu`);
  });
}

/** Clears every sold-out flag (start of service). */
export async function clearSoldOut(restaurantId: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const list = await r.rdb.product.findMany({ where: { soldOut: true }, select: { id: true, active: true, number: true, nameI18n: true } });
    if (!list.length) return { cleared: 0 };
    await r.rdb.product.updateMany({ where: { id: { in: list.map((p) => p.id) } }, data: { soldOut: false } });
    await audit(r.rctx, { action: "product.sold_out", entity: "Product", restaurantId, data: { soldOut: false, cleared: list.length, products: list.map((p) => (p.nameI18n as Record<string, string>).es) } });
    await publishMany(list.map((p) => [`restaurant:${restaurantId}`, { type: "product.updated", productId: p.id, soldOut: false, active: p.active }]));
    invalidateCatalog(restaurantId);
    revalidatePath(`/app/${r.restaurant.slug}/menu`);
    return { cleared: list.length };
  });
}

export async function setProductActive(restaurantId: string, id: string, active: boolean) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const p = await r.rdb.product.findFirstOrThrow({ where: { id } });
    await r.rdb.product.update({ where: { id }, data: { active } });
    await publishMany([[`restaurant:${restaurantId}`, { type: "product.updated", productId: id, soldOut: p.soldOut, active }]]);
    await changed(r);
  });
}

export async function reorderProducts(restaurantId: string, categoryId: string, ids: string[]) {
  return run(async () => {
    const list = z.array(z.string()).max(1000).parse(ids);
    const r = await restaurantAction(restaurantId);
    await r.rdb.$transaction(list.map((id, i) => r.rdb.product.updateMany({ where: { id, categoryId }, data: { sortOrder: i } })));
    await changed(r);
  });
}

// ───────────────────────────── CSV import ─────────────────────────────

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

/**
 * Upserts products from CSV rows: match by (category, number), else by Spanish name.
 * Unknown categories are created (kind FOOD). Invalid rows are skipped and reported.
 */
export async function importCsv(restaurantId: string, records: CsvRecord[]) {
  return run(async () => {
    const t = await getMenuT();
    if (!Array.isArray(records) || records.length === 0) throw new AppError(t("errors.csvEmpty"), "EMPTY");
    if (records.length > CSV_MAX_ROWS) throw new AppError(t("errors.csvTooMany", { max: CSV_MAX_ROWS }), "TOO_MANY");
    const r = await restaurantAction(restaurantId);
    const { valid, errors } = validateCsv(records, t);
    const rowErrors: CsvRowError[] = [...errors];

    const cats = await r.rdb.category.findMany({ orderBy: { sortOrder: "asc" } });
    const catByName = new Map(cats.map((c) => [norm((c.nameI18n as Record<string, string>).es ?? ""), c.id]));
    const products = await r.rdb.product.findMany({ select: { id: true, categoryId: true, number: true, nameI18n: true, descriptionI18n: true, sortOrder: true } });
    const current = new Map(products.map((p) => [p.id, p]));
    // Columns missing from the file are left untouched on existing products.
    const has = new Set(records.flatMap((rec) => Object.keys(rec ?? {})));
    const byNumber = new Map(products.filter((p) => p.number != null).map((p) => [`${p.categoryId}:${p.number}`, p.id]));
    const byName = new Map(products.map((p) => [norm((p.nameI18n as Record<string, string>).es ?? ""), p.id]));
    const maxSort = new Map<string, number>();
    for (const p of products) maxSort.set(p.categoryId, Math.max(maxSort.get(p.categoryId) ?? -1, p.sortOrder));

    let created = 0;
    let updated = 0;
    let newCategories = 0;
    let catSort = cats.length;
    const seen = new Set<string>();

    for (const { row, data } of valid) {
      try {
        let categoryId = catByName.get(norm(data.category));
        if (!categoryId) {
          categoryId = (await r.rdb.category.create({ data: { restaurantId, kind: "FOOD", nameI18n: { es: data.category, en: "", fr: "", de: "", zh: "" }, sortOrder: catSort++ } })).id;
          catByName.set(norm(data.category), categoryId);
          newCategories++;
        }
        const key = data.number != null ? `${categoryId}:${data.number}` : null;
        const existingId = (key && byNumber.get(key)) || byName.get(norm(data.name_es));
        const dedupe = existingId ?? key ?? `name:${norm(data.name_es)}`;
        if (seen.has(dedupe)) {
          rowErrors.push({ row, message: t("errors.csvDuplicateRow") });
          continue;
        }
        seen.add(dedupe);
        const fields = {
          categoryId,
          number: data.number,
          nameI18n: { es: data.name_es, en: data.name_en, fr: data.name_fr, de: data.name_de, zh: data.name_zh },
          descriptionI18n: { es: data.description_es, en: data.description_en, fr: data.description_fr, de: data.description_de, zh: data.description_zh },
          allergens: data.allergens,
          tags: data.tags,
          unitsLabel: data.units || null,
          aLaCartePrice: data.price,
          countsAsDishes: data.counts_as_dishes,
          isMixed: data.mixed,
          active: data.active,
        };
        if (existingId) {
          const prev = current.get(existingId);
          const merge = (base: unknown, col: "name" | "description") => {
            const b = (base && typeof base === "object" ? base : {}) as Record<string, string>;
            const out: Record<string, string> = { ...b };
            for (const l of LOCALES) if (has.has(`${col}_${l}`)) out[l] = fields[col === "name" ? "nameI18n" : "descriptionI18n"][l];
            return out;
          };
          await r.rdb.product.update({
            where: { id: existingId },
            data: {
              categoryId,
              nameI18n: merge(prev?.nameI18n, "name"),
              descriptionI18n: merge(prev?.descriptionI18n, "description"),
              ...(has.has("number") ? { number: fields.number } : {}),
              ...(has.has("allergens") ? { allergens: fields.allergens } : {}),
              ...(has.has("tags") ? { tags: fields.tags } : {}),
              ...(has.has("units") ? { unitsLabel: fields.unitsLabel } : {}),
              ...(has.has("price") ? { aLaCartePrice: fields.aLaCartePrice } : {}),
              ...(has.has("counts_as_dishes") ? { countsAsDishes: fields.countsAsDishes } : {}),
              ...(has.has("mixed") ? { isMixed: fields.isMixed } : {}),
              ...(has.has("active") ? { active: fields.active } : {}),
            },
          });
          updated++;
        } else {
          const sortOrder = (maxSort.get(categoryId) ?? -1) + 1;
          maxSort.set(categoryId, sortOrder);
          const p = await r.rdb.product.create({ data: { ...fields, restaurantId, sortOrder } });
          if (key) byNumber.set(key, p.id);
          byName.set(norm(data.name_es), p.id);
          created++;
        }
      } catch (e) {
        console.error("[csv import]", e);
        rowErrors.push({ row, message: t("errors.csvRowSaveFailed") });
      }
    }
    if (created || updated || newCategories) await changed(r);
    rowErrors.sort((a, b) => a.row - b.row);
    return { created, updated, newCategories, errors: rowErrors.slice(0, 200), errorCount: rowErrors.length };
  });
}
