import { requireRestaurant } from "@/server/context";
import { PageHeader } from "@/components/backoffice/page-header";
import { tr } from "@/i18n/config";
import { getAdminLocale, getAdminT } from "@/i18n/admin";
import { AllergenMatrix } from "./allergen-matrix";

export async function generateMetadata() {
  const t = await getAdminT("allergens");
  return { title: t("meta.title") };
}

export default async function AllergensPage({ params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const [t, locale] = await Promise.all([getAdminT("allergens"), getAdminLocale()]);
  const [categories, products, allergens] = await Promise.all([
    r.rdb.category.findMany({ orderBy: { sortOrder: "asc" } }),
    r.rdb.product.findMany({ orderBy: [{ sortOrder: "asc" }, { number: "asc" }], select: { id: true, categoryId: true, number: true, nameI18n: true, allergens: true, active: true } }),
    r.rdb.allergen.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title={t("meta.title")} description={t("header.description")} />
      <AllergenMatrix
        restaurantId={r.restaurant.id}
        slug={r.restaurant.slug}
        categories={categories.map((c) => ({ id: c.id, name: tr(c.nameI18n, "es"), icon: c.icon, active: c.active }))}
        products={products.map((p) => ({ id: p.id, categoryId: p.categoryId, number: p.number, name: tr(p.nameI18n, "es"), allergens: p.allergens, active: p.active }))}
        allergens={allergens.map((a) => ({ code: a.code, name: tr(a.nameI18n, locale) }))}
      />
    </>
  );
}
