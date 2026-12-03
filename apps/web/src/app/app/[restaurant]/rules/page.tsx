import { requireRestaurant } from "@/server/context";
import { PageHeader } from "@/components/backoffice/page-header";
import { DEFAULT_RESTAURANT_RULES, type RestaurantRulesInput } from "@/domain/menu";
import { tr } from "@/i18n/config";
import { getAdminT } from "@/i18n/admin";
import { RulesForm, type MenuOverride } from "./rules-form";

export async function generateMetadata() {
  const t = await getAdminT("rules");
  return { title: t("meta.title") };
}

export default async function RulesPage({ params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const t = await getAdminT("rules");
  const [rules, menus] = await Promise.all([
    r.rdb.restaurantRules.findFirst({ where: { restaurantId: r.restaurant.id } }),
    r.rdb.buffetMenu.findMany({
      orderBy: { sortOrder: "asc" },
      include: { rules: true, categoryRules: { include: { category: { select: { nameI18n: true } } } } },
    }),
  ]);

  const initial: RestaurantRulesInput = rules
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

  const overrides: MenuOverride[] = menus.map((m) => ({
    id: m.id,
    name: m.name,
    type: m.type,
    color: m.color,
    active: m.active,
    rules: m.rules
      ? {
          maxDishesPerPersonPerRound: m.rules.maxDishesPerPersonPerRound,
          roundIntervalMinutes: m.rules.roundIntervalMinutes,
          intervalStartsOn: m.rules.intervalStartsOn,
          maxRounds: m.rules.maxRounds,
          maxSessionMinutes: m.rules.maxSessionMinutes,
          childrenCountForLimit: m.rules.childrenCountForLimit,
          infantsCountForLimit: m.rules.infantsCountForLimit,
          drinksCountForLimit: m.rules.drinksCountForLimit,
          dessertsCountForLimit: m.rules.dessertsCountForLimit,
          wastePolicyText: m.rules.wastePolicyText,
          extra: m.rules.extra as unknown,
        }
      : null,
    categories: m.categoryRules.map((c) => ({
      categoryId: c.categoryId,
      name: tr(c.category.nameI18n, "es"),
      mode: c.mode,
      quotaPerPerson: c.quotaPerPerson,
      countsForLimit: c.countsForLimit,
    })),
  }));

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
      />
      <RulesForm restaurantId={r.restaurant.id} slug={r.restaurant.slug} initial={initial} hasRow={!!rules} menus={overrides} />
    </>
  );
}
