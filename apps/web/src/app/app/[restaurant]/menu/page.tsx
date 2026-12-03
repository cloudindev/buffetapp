import { requireRestaurant } from "@/server/context";
import { PageHeader } from "@/components/backoffice/page-header";
import { tr } from "@/i18n/config";
import { getAdminLocale } from "@/i18n/admin";
import { getMenuT } from "./menu-t";
import { MenuManager } from "./menu-manager";
import { toI18n, type CategoryRow, type ImageSet, type ProductRow } from "./types";

export async function generateMetadata() {
  const t = await getMenuT();
  return { title: t("meta.title") };
}

export default async function MenuPage({ params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const [t, locale] = await Promise.all([getMenuT(), getAdminLocale()]);
  const [categories, products, stations, allergens, tags] = await Promise.all([
    r.rdb.category.findMany({ orderBy: [{ sortOrder: "asc" }] }),
    r.rdb.product.findMany({ orderBy: [{ sortOrder: "asc" }, { number: "asc" }] }),
    r.rdb.kdsStation.findMany({ orderBy: { sortOrder: "asc" } }),
    r.rdb.allergen.findMany({ orderBy: { sortOrder: "asc" } }),
    r.rdb.dietaryTag.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  const cats: CategoryRow[] = categories.map((c) => ({ id: c.id, kind: c.kind, name: toI18n(c.nameI18n), icon: c.icon, sortOrder: c.sortOrder, active: c.active, kdsStationId: c.kdsStationId }));
  const rows: ProductRow[] = products.map((p) => ({
    id: p.id,
    categoryId: p.categoryId,
    number: p.number,
    name: toI18n(p.nameI18n),
    description: toI18n(p.descriptionI18n),
    imageUrl: p.imageUrl,
    images: (p.images as ImageSet | null) ?? null,
    blurhash: p.blurhash,
    allergens: p.allergens,
    tags: p.tags,
    unitsLabel: p.unitsLabel,
    aLaCartePrice: p.aLaCartePrice,
    countsAsDishes: p.countsAsDishes,
    isMixed: p.isMixed,
    active: p.active,
    soldOut: p.soldOut,
    sortOrder: p.sortOrder,
    kdsStationId: p.kdsStationId,
  }));

  return (
    <>
      <PageHeader title={t("meta.title")} description={t("page.description")} />
      <MenuManager
        restaurantId={r.restaurant.id}
        slug={r.restaurant.slug}
        categories={cats}
        products={rows}
        stations={stations.map((s) => ({ id: s.id, name: s.name, color: s.color }))}
        allergens={allergens.map((a) => ({ code: a.code, name: tr(a.nameI18n, locale) }))}
        tags={tags.map((tag) => ({ code: tag.code, name: tr(tag.nameI18n, locale) }))}
      />
    </>
  );
}
