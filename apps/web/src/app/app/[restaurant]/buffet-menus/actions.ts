"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { invalidateCatalog } from "@/server/services/catalog";
import type { Prisma } from "@/generated/prisma/client";

type Ctx = Awaited<ReturnType<typeof restaurantAction>>;

function done(r: Ctx) {
  invalidateCatalog(r.restaurant.id);
  revalidatePath(`/app/${r.restaurant.slug}/buffet-menus`);
  revalidatePath(`/app/${r.restaurant.slug}/rules`);
}

const id = z.string().min(1);
const mode = z.enum(["INCLUDED", "SUPPLEMENT", "NOT_AVAILABLE"]);
const menuType = z.enum(["UNLIMITED_ROUNDS", "FIXED_QUOTA", "TAKEAWAY"]);
const time = z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, "Hora en formato HH:mm (p. ej. 20:30)");
const cents = z.number().int("Importe no válido").min(0, "El precio no puede ser negativo").max(1_000_000, "Importe demasiado alto");
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color no válido").nullable();
const optInt = (min: number, max: number) => z.number().int().min(min).max(max).nullable();

function omit<T extends object, K extends keyof T>(o: T, keys: K[]): Omit<T, K> {
  const c = { ...o };
  for (const k of keys) delete c[k];
  return c;
}

async function loadMenu(r: Ctx, menuId: string) {
  const m = await r.rdb.buffetMenu.findFirst({ where: { id: menuId } });
  if (!m) throw new AppError("Menú no encontrado", "NOT_FOUND", 404);
  return m;
}

// ───────────────────────────── Menus ─────────────────────────────

const createInput = z.object({ restaurantId: id, name: z.string().trim().min(2, "Nombre demasiado corto").max(80), type: menuType });

export async function createMenu(input: z.input<typeof createInput>) {
  return run(async () => {
    const d = createInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    const count = await r.rdb.buffetMenu.count();
    const quota = d.type !== "UNLIMITED_ROUNDS";
    const m = await r.rdb.buffetMenu.create({
      data: {
        restaurantId: d.restaurantId,
        name: d.name,
        nameI18n: { es: d.name },
        type: d.type,
        excludeMixed: quota,
        color: ["#FFB4AA", "#7AA7FF", "#5BD69A", "#C38CFF", "#F2B84B", "#4FD1C5"][count % 6],
        sortOrder: count,
        active: true,
        // Quota menus have no round limit/interval by default; quotas are configured afterwards.
        rules: { create: quota ? { maxDishesPerPersonPerRound: 0, roundIntervalMinutes: 0, extra: { quotas: [] } } : {} },
      },
    });
    await audit(r.rctx, { action: "menu.create", entity: "BuffetMenu", entityId: m.id, restaurantId: d.restaurantId, data: { name: m.name, type: m.type } });
    done(r);
    return { id: m.id };
  });
}

const updateInput = z.object({
  restaurantId: id,
  id,
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(80),
  nameI18n: z.object({ es: z.string().trim().max(80), en: z.string().trim().max(80), fr: z.string().trim().max(80), de: z.string().trim().max(80), zh: z.string().trim().max(80).default("") }),
  type: menuType,
  description: z.string().trim().max(400),
  includesDrinks: z.boolean(),
  includesDessert: z.boolean(),
  excludeMixed: z.boolean(),
  defaultMode: mode,
  color,
  active: z.boolean(),
});

export async function updateMenu(input: z.input<typeof updateInput>) {
  return run(async () => {
    const d = updateInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    const before = await loadMenu(r, d.id);
    const i18n = Object.fromEntries(Object.entries({ ...d.nameI18n, es: d.nameI18n.es || d.name }).filter(([, v]) => v));
    await r.rdb.buffetMenu.update({
      where: { id: d.id },
      data: {
        name: d.name,
        nameI18n: i18n,
        type: d.type,
        description: d.description || null,
        includesDrinks: d.includesDrinks,
        includesDessert: d.includesDessert,
        excludeMixed: d.excludeMixed,
        defaultMode: d.defaultMode,
        color: d.color,
        active: d.active,
      },
    });
    if (before.active !== d.active) {
      await audit(r.rctx, { action: d.active ? "menu.activate" : "menu.deactivate", entity: "BuffetMenu", entityId: d.id, restaurantId: d.restaurantId, data: { name: d.name } });
    }
    done(r);
  });
}

export async function reorderMenus(restaurantId: string, ids: string[]) {
  return run(async () => {
    const d = z.object({ restaurantId: id, ids: z.array(id).max(100) }).parse({ restaurantId, ids });
    const r = await restaurantAction(d.restaurantId);
    for (const [i, menuId] of d.ids.entries()) await r.rdb.buffetMenu.update({ where: { id: menuId }, data: { sortOrder: i } });
    done(r);
  });
}

export async function duplicateMenu(restaurantId: string, menuId: string) {
  return run(async () => {
    const r = await restaurantAction(z.string().parse(restaurantId));
    const m = await r.rdb.buffetMenu.findFirst({ where: { id: menuId }, include: { priceRules: { orderBy: [{ priority: "desc" }, { id: "asc" }] }, products: true, categoryRules: true, rules: true } });
    if (!m) throw new AppError("Menú no encontrado", "NOT_FOUND", 404);
    const count = await r.rdb.buffetMenu.count();
    const name = `${m.name} (copia)`.slice(0, 80);
    const rules = m.rules ? omit(m.rules, ["menuId", "extra"]) : {};
    const copy = await r.rdb.buffetMenu.create({
      data: {
        restaurantId: m.restaurantId,
        name,
        nameI18n: { ...(m.nameI18n as Record<string, string>), es: name },
        type: m.type,
        description: m.description,
        includesDrinks: m.includesDrinks,
        includesDessert: m.includesDessert,
        excludeMixed: m.excludeMixed,
        defaultMode: m.defaultMode,
        color: m.color,
        sortOrder: count,
        active: false,
        priceRules: { create: m.priceRules.map((p) => omit(p, ["id", "menuId"])) },
        products: { create: m.products.map((p) => omit(p, ["menuId"])) },
        categoryRules: { create: m.categoryRules.map((c) => omit(c, ["menuId"])) },
        rules: { create: { ...rules, extra: (m.rules?.extra ?? {}) as Prisma.InputJsonValue } },
      },
    });
    await audit(r.rctx, { action: "menu.duplicate", entity: "BuffetMenu", entityId: copy.id, restaurantId: m.restaurantId, data: { from: m.name } });
    done(r);
    return { id: copy.id, name };
  });
}

export async function deleteMenu(restaurantId: string, menuId: string) {
  return run(async () => {
    const r = await restaurantAction(z.string().parse(restaurantId));
    const m = await loadMenu(r, menuId);
    const used = await r.rdb.tableSession.count({ where: { menuId } });
    if (used > 0) {
      // Sessions keep a reference to the menu (history, reports): deactivate instead of deleting.
      await r.rdb.buffetMenu.update({ where: { id: menuId }, data: { active: false } });
      await audit(r.rctx, { action: "menu.deactivate", entity: "BuffetMenu", entityId: menuId, restaurantId: m.restaurantId, data: { name: m.name, reason: "has_sessions" } });
      done(r);
      return { deactivated: true };
    }
    await r.rdb.buffetMenu.delete({ where: { id: menuId } });
    await audit(r.rctx, { action: "menu.delete", entity: "BuffetMenu", entityId: menuId, restaurantId: m.restaurantId, data: { name: m.name } });
    done(r);
    return { deactivated: false };
  });
}

// ───────────────────────────── Price rules ─────────────────────────────

const ruleFields = z
  .object({
    label: z.string().trim().min(1, "Pon un nombre a la franja").max(40, "Nombre demasiado largo"),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7),
    startTime: time,
    endTime: time,
    onHolidays: z.enum(["ANY", "ONLY", "EXCLUDE"]),
    excludeHolidayEve: z.boolean(),
    includeHolidayEve: z.boolean(),
    adultPrice: cents,
    childPrice: cents,
    infantPrice: cents,
    priority: z.number().int().min(-100).max(1000),
  })
  .refine((v) => v.startTime !== v.endTime, { message: "La hora de inicio y fin no pueden ser iguales", path: ["endTime"] })
  .refine((v) => !(v.excludeHolidayEve && v.includeHolidayEve), { message: "Una franja no puede incluir y excluir vísperas a la vez", path: ["includeHolidayEve"] })
  .transform((v) => ({ ...v, daysOfWeek: v.daysOfWeek.length === 7 ? [] : [...new Set(v.daysOfWeek)].sort() }));

export async function createPriceRule(input: { restaurantId: string; menuId: string }) {
  return run(async () => {
    const d = z.object({ restaurantId: id, menuId: id }).parse(input);
    const r = await restaurantAction(d.restaurantId);
    const m = await r.rdb.buffetMenu.findFirst({ where: { id: d.menuId }, include: { priceRules: { orderBy: { priority: "desc" } } } });
    if (!m) throw new AppError("Menú no encontrado", "NOT_FOUND", 404);
    const top = m.priceRules[0];
    const rule = await r.rdb.menuPriceRule.create({
      data: {
        menuId: d.menuId,
        label: m.priceRules.length ? `Franja ${m.priceRules.length + 1}` : "Todos los días",
        daysOfWeek: [],
        startTime: "13:00",
        endTime: "23:30",
        onHolidays: "ANY",
        adultPrice: top?.adultPrice ?? 0,
        childPrice: top?.childPrice ?? 0,
        infantPrice: 0,
        priority: m.priceRules.length ? Math.max(...m.priceRules.map((p) => p.priority)) + 10 : 10,
      },
    });
    done(r);
    return { id: rule.id };
  });
}

export async function updatePriceRule(input: { restaurantId: string; id: string } & z.input<typeof ruleFields>) {
  return run(async () => {
    const { restaurantId, id: ruleId, ...rest } = input;
    const d = ruleFields.parse(rest);
    const r = await restaurantAction(z.string().parse(restaurantId));
    await r.rdb.menuPriceRule.update({ where: { id: ruleId }, data: d });
    done(r);
  });
}

export async function deletePriceRule(restaurantId: string, ruleId: string) {
  return run(async () => {
    const r = await restaurantAction(z.string().parse(restaurantId));
    await r.rdb.menuPriceRule.delete({ where: { id: ruleId } });
    done(r);
  });
}

// ───────────────────────────── Products & categories ─────────────────────────────

const productInput = z
  .object({
    restaurantId: id,
    menuId: id,
    productId: id,
    /** null = remove the product override (inherit from category / menu defaults) */
    mode: mode.nullable(),
    supplementPrice: cents.nullable(),
    maxPerPersonPerRound: optInt(1, 99),
    maxPerSession: optInt(1, 999),
  })
  .refine((v) => v.mode !== null || (v.maxPerPersonPerRound == null && v.maxPerSession == null), {
    message: "Para poner límites, elige cómo se ofrece el producto",
    path: ["mode"],
  });

export async function setMenuProduct(input: z.input<typeof productInput>) {
  return run(async () => {
    const d = productInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    await loadMenu(r, d.menuId);
    const product = await r.rdb.product.findFirst({ where: { id: d.productId }, select: { id: true } });
    if (!product) throw new AppError("Producto no encontrado", "NOT_FOUND", 404);
    const key = { menuId_productId: { menuId: d.menuId, productId: d.productId } };
    if (d.mode === null) {
      await r.rdb.menuProduct.deleteMany({ where: { menuId: d.menuId, productId: d.productId } });
    } else {
      const data = {
        mode: d.mode,
        supplementPrice: d.mode === "SUPPLEMENT" ? d.supplementPrice : null,
        maxPerPersonPerRound: d.mode === "NOT_AVAILABLE" ? null : d.maxPerPersonPerRound,
        maxPerSession: d.mode === "NOT_AVAILABLE" ? null : d.maxPerSession,
      };
      await r.rdb.menuProduct.upsert({ where: key, create: { menuId: d.menuId, productId: d.productId, ...data }, update: data });
    }
    done(r);
  });
}

const categoryInput = z.object({
  restaurantId: id,
  menuId: id,
  categoryId: id,
  /** null = no category rule (products follow the menu defaults) */
  mode: mode.nullable(),
  quotaPerPerson: optInt(0, 99),
  countsForLimit: z.boolean().nullable(),
  /** Bulk: products of the category drop their individual mode and follow the category. */
  applyToProducts: z.boolean(),
});

export async function setCategoryRule(input: z.input<typeof categoryInput>) {
  return run(async () => {
    const d = categoryInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    const menu = await loadMenu(r, d.menuId);
    const cat = await r.rdb.category.findFirst({ where: { id: d.categoryId } });
    if (!cat) throw new AppError("Categoría no encontrada", "NOT_FOUND", 404);
    const key = { menuId_categoryId: { menuId: d.menuId, categoryId: d.categoryId } };
    if (d.mode === null && d.quotaPerPerson == null && d.countsForLimit == null) {
      await r.rdb.menuCategoryRule.deleteMany({ where: { menuId: d.menuId, categoryId: d.categoryId } });
    } else {
      // A category rule always carries a mode; "según el menú" stores what the menu would do anyway.
      // Drinks/desserts not included are charged à la carte, which a category mode can't express.
      const included = cat.kind === "DRINK" ? menu.includesDrinks : cat.kind === "DESSERT" ? menu.includesDessert : true;
      if (d.mode === null && !included) throw new AppError("Elige cómo se ofrece la categoría para poder fijar cupo o límite", "VALIDATION");
      const fallback = cat.kind === "FOOD" ? menu.defaultMode : "INCLUDED";
      const data = { mode: d.mode ?? fallback, quotaPerPerson: d.quotaPerPerson || null, countsForLimit: d.countsForLimit };
      await r.rdb.menuCategoryRule.upsert({ where: key, create: { menuId: d.menuId, categoryId: d.categoryId, ...data }, update: data });
    }
    let affected = 0;
    if (d.applyToProducts) {
      const ids = (await r.rdb.product.findMany({ where: { categoryId: d.categoryId }, select: { id: true } })).map((p) => p.id);
      const overrides = await r.rdb.menuProduct.findMany({ where: { menuId: d.menuId, productId: { in: ids } } });
      for (const o of overrides) {
        affected++;
        const hasLimits = o.maxPerPersonPerRound != null || o.maxPerSession != null;
        if (hasLimits && d.mode && d.mode !== "NOT_AVAILABLE") {
          // Keep per-product limits but align the mode with the category.
          await r.rdb.menuProduct.update({ where: { menuId_productId: { menuId: o.menuId, productId: o.productId } }, data: { mode: d.mode, supplementPrice: d.mode === "SUPPLEMENT" ? o.supplementPrice : null } });
        } else {
          await r.rdb.menuProduct.delete({ where: { menuId_productId: { menuId: o.menuId, productId: o.productId } } });
        }
      }
    }
    await audit(r.rctx, { action: "menu.category_rule", entity: "BuffetMenu", entityId: d.menuId, restaurantId: d.restaurantId, data: { category: d.categoryId, mode: d.mode, bulk: d.applyToProducts, affected } });
    done(r);
    return { affected };
  });
}

// ───────────────────────────── Menu rules ─────────────────────────────

const quota = z.object({
  key: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1, "Pon nombre a cada cupo").max(40),
  perPerson: z.number().int().min(1, "El cupo debe ser al menos 1").max(99),
  kinds: z.array(z.enum(["FOOD", "DRINK", "DESSERT"])).optional(),
  categoryIds: z.array(id).optional(),
});

const rulesInput = z.object({
  restaurantId: id,
  menuId: id,
  maxDishesPerPersonPerRound: optInt(0, 50),
  roundIntervalMinutes: optInt(0, 120),
  intervalStartsOn: z.enum(["SENT", "SERVED"]).nullable(),
  maxRounds: optInt(0, 100),
  maxSessionMinutes: optInt(0, 600),
  childrenCountForLimit: z.boolean().nullable(),
  infantsCountForLimit: z.boolean().nullable(),
  drinksCountForLimit: z.boolean().nullable(),
  dessertsCountForLimit: z.boolean().nullable(),
  wastePolicyText: z.string().trim().max(500).nullable(),
  quotas: z
    .array(quota)
    .max(12)
    .refine((qs) => qs.every((q) => (q.kinds?.length ?? 0) + (q.categoryIds?.length ?? 0) > 0), "Cada cupo debe aplicarse a algún tipo o categoría")
    .refine((qs) => new Set(qs.map((q) => q.key)).size === qs.length, "Hay dos cupos con la misma clave"),
});

export async function updateMenuRules(input: z.input<typeof rulesInput>) {
  return run(async () => {
    const { restaurantId, menuId, quotas, ...fields } = rulesInput.parse(input);
    const r = await restaurantAction(restaurantId);
    await loadMenu(r, menuId);
    // null = inherit the general text; "" = this menu shows no waste notice (an explicit override).
    const existing = await r.rdb.menuRules.findFirst({ where: { menuId } });
    const prevExtra = existing?.extra && typeof existing.extra === "object" && !Array.isArray(existing.extra) ? (existing.extra as Record<string, unknown>) : {};
    const extra = { ...prevExtra, quotas: quotas.map((q) => ({ key: q.key, label: q.label, perPerson: q.perPerson, ...(q.kinds?.length ? { kinds: q.kinds } : {}), ...(q.categoryIds?.length ? { categoryIds: q.categoryIds } : {}) })) } as Prisma.InputJsonValue;
    if (existing) await r.rdb.menuRules.update({ where: { menuId }, data: { ...fields, extra } });
    else await r.rdb.menuRules.create({ data: { menuId, ...fields, extra } });
    done(r);
  });
}
