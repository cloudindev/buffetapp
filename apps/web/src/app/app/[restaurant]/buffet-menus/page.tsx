import { requireRestaurant } from "@/server/context";
import { now } from "@/server/clock";
import { PageHeader } from "@/components/backoffice/page-header";
import { DEFAULT_RESTAURANT_RULES, type QuotaGroup, type RestaurantRulesInput } from "@/domain/menu";
import { tr } from "@/i18n/config";
import { getAdminT } from "@/i18n/admin";
import { localParts } from "@/lib/time";
import { BuffetMenusManager } from "./buffet-menus-manager";
import type { I18n, MenuDTO, PageData } from "./types";

export async function generateMetadata() {
  const t = await getAdminT("buffetMenus");
  return { title: t("meta.title") };
}

function quotasOf(extra: unknown): QuotaGroup[] {
  const q = extra && typeof extra === "object" ? (extra as { quotas?: unknown }).quotas : null;
  if (!Array.isArray(q)) return [];
  return q
    .filter((g): g is QuotaGroup => !!g && typeof g === "object" && typeof g.key === "string" && typeof g.perPerson === "number")
    .map((g) => ({ key: g.key, label: g.label ?? "", perPerson: g.perPerson, kinds: g.kinds ?? [], categoryIds: g.categoryIds ?? [] }));
}

const i18n = (v: unknown, fallback: string): I18n => {
  const o = v && typeof v === "object" ? (v as Record<string, string>) : {};
  return { es: o.es || fallback, en: o.en ?? "", fr: o.fr ?? "", de: o.de ?? "", zh: o.zh ?? "" };
};

export default async function BuffetMenusPage({ params, searchParams }: { params: Promise<{ restaurant: string }>; searchParams: Promise<{ menu?: string; view?: string; tab?: string }> }) {
  const { restaurant: slug } = await params;
  const sp = await searchParams;
  const r = await requireRestaurant(slug);
  const [menus, categories, products, holidays, rules, t, tm] = await Promise.all([
    r.rdb.buffetMenu.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        priceRules: { orderBy: [{ priority: "desc" }, { id: "asc" }] },
        products: true,
        categoryRules: true,
        rules: true,
        _count: { select: { sessions: true } },
        sessions: { where: { status: { in: ["OPEN", "BILL_REQUESTED"] } }, select: { id: true } },
      },
    }),
    r.rdb.category.findMany({ orderBy: [{ sortOrder: "asc" }] }),
    r.rdb.product.findMany({ orderBy: [{ sortOrder: "asc" }, { number: "asc" }], select: { id: true, number: true, nameI18n: true, categoryId: true, aLaCartePrice: true, isMixed: true, active: true, soldOut: true, countsAsDishes: true } }),
    r.rdb.holiday.findMany({ orderBy: { date: "asc" }, select: { date: true, name: true } }),
    r.rdb.restaurantRules.findFirst({ where: { restaurantId: r.restaurant.id } }),
    now(),
    getAdminT("buffetMenus"),
  ]);

  const restaurantRules: RestaurantRulesInput = rules
    ? {
        maxDishesPerPersonPerRound: rules.maxDishesPerPersonPerRound,
        roundIntervalMinutes: rules.roundIntervalMinutes,
        intervalStartsOn: rules.intervalStartsOn,
        maxRounds: rules.maxRounds,
        maxSessionMinutes: rules.maxSessionMinutes,
        childrenCountForLimit: rules.childrenCountForLimit,
        infantsCountForLimit: rules.infantsCountForLimit,
        drinksCountForLimit: rules.drinksCountForLimit,
        dessertsCountForLimit: rules.dessertsCountForLimit,
        wastePolicyText: rules.wastePolicyText,
      }
    : DEFAULT_RESTAURANT_RULES;

  const menuDtos: MenuDTO[] = menus.map((m) => ({
    id: m.id,
    name: m.name,
    nameI18n: i18n(m.nameI18n, m.name),
    type: m.type,
    description: m.description ?? "",
    includesDrinks: m.includesDrinks,
    includesDessert: m.includesDessert,
    excludeMixed: m.excludeMixed,
    defaultMode: m.defaultMode,
    color: m.color,
    active: m.active,
    sortOrder: m.sortOrder,
    sessionCount: m._count.sessions,
    openSessionCount: m.sessions.length,
    priceRules: m.priceRules.map((p) => ({
      id: p.id,
      label: p.label,
      daysOfWeek: p.daysOfWeek,
      startTime: p.startTime,
      endTime: p.endTime,
      onHolidays: p.onHolidays,
      excludeHolidayEve: p.excludeHolidayEve,
      includeHolidayEve: p.includeHolidayEve,
      adultPrice: p.adultPrice,
      childPrice: p.childPrice,
      infantPrice: p.infantPrice,
      priority: p.priority,
    })),
    products: m.products.map((p) => ({ productId: p.productId, mode: p.mode, supplementPrice: p.supplementPrice, maxPerPersonPerRound: p.maxPerPersonPerRound, maxPerSession: p.maxPerSession })),
    categoryRules: m.categoryRules.map((c) => ({ categoryId: c.categoryId, mode: c.mode, quotaPerPerson: c.quotaPerPerson, countsForLimit: c.countsForLimit })),
    rules: {
      maxDishesPerPersonPerRound: m.rules?.maxDishesPerPersonPerRound ?? null,
      roundIntervalMinutes: m.rules?.roundIntervalMinutes ?? null,
      intervalStartsOn: m.rules?.intervalStartsOn ?? null,
      maxRounds: m.rules?.maxRounds ?? null,
      maxSessionMinutes: m.rules?.maxSessionMinutes ?? null,
      childrenCountForLimit: m.rules?.childrenCountForLimit ?? null,
      infantsCountForLimit: m.rules?.infantsCountForLimit ?? null,
      drinksCountForLimit: m.rules?.drinksCountForLimit ?? null,
      dessertsCountForLimit: m.rules?.dessertsCountForLimit ?? null,
      wastePolicyText: m.rules?.wastePolicyText ?? null,
      quotas: quotasOf(m.rules?.extra),
    },
  }));

  const data: PageData = {
    restaurantId: r.restaurant.id,
    slug: r.restaurant.slug,
    timezone: r.restaurant.timezone,
    currency: r.restaurant.currency,
    today: localParts(t, r.restaurant.timezone).date,
    menus: menuDtos,
    categories: categories.map((c) => ({ id: c.id, name: tr(c.nameI18n, "es"), kind: c.kind, icon: c.icon, active: c.active })),
    products: products.map((p) => ({ id: p.id, number: p.number, name: tr(p.nameI18n, "es"), categoryId: p.categoryId, aLaCartePrice: p.aLaCartePrice, isMixed: p.isMixed, active: p.active, soldOut: p.soldOut, countsAsDishes: p.countsAsDishes })),
    holidays,
    restaurantRules,
  };

  return (
    <>
      <PageHeader
        title={tm("meta.title")}
        description={tm("page.description")}
      />
      <BuffetMenusManager
        data={data}
        initial={{ menuId: sp.menu ?? null, view: sp.view === "matrix" ? "matrix" : "menus", tab: sp.tab === "general" || sp.tab === "rules" ? sp.tab : "prices" }}
      />
    </>
  );
}
