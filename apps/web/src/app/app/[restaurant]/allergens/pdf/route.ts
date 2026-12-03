import { requireRestaurant } from "@/server/context";
import { now } from "@/server/clock";
import { tr } from "@/i18n/config";
import { renderAllergenSheet } from "@/server/pdf/allergen-sheet";
import { ALLERGEN_SHORT_ES } from "../short-names";
import { getAdminT } from "@/i18n/admin";

/** GET ?category=<id>&hidden=1 → landscape A4 allergen chart. By default only what guests see. */
export async function GET(req: Request, { params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const url = new URL(req.url);
  const categoryId = url.searchParams.get("category") || null;
  const includeHidden = url.searchParams.get("hidden") === "1";

  const [categories, products, allergens, t] = await Promise.all([
    r.rdb.category.findMany({ where: { ...(categoryId ? { id: categoryId } : {}), ...(includeHidden ? {} : { active: true }) }, orderBy: { sortOrder: "asc" } }),
    r.rdb.product.findMany({
      where: { ...(categoryId ? { categoryId } : {}), ...(includeHidden ? {} : { active: true }) },
      orderBy: [{ sortOrder: "asc" }, { number: "asc" }],
      select: { categoryId: true, number: true, nameI18n: true, allergens: true },
    }),
    r.rdb.allergen.findMany({ orderBy: { sortOrder: "asc" } }),
    now(),
  ]);
  if (categoryId && categories.length === 0) return new Response((await getAdminT("allergens"))("pdf.categoryNotFound"), { status: 404 });

  const groups = categories
    .map((c) => ({
      name: tr(c.nameI18n, "es"),
      products: products.filter((p) => p.categoryId === c.id).map((p) => ({ number: p.number, name: tr(p.nameI18n, "es"), allergens: p.allergens })),
    }))
    .filter((g) => g.products.length > 0);

  const dateLabel = new Intl.DateTimeFormat("es-ES", { timeZone: r.restaurant.timezone, day: "numeric", month: "long", year: "numeric" }).format(t);
  const pdf = await renderAllergenSheet({
    restaurantName: r.restaurant.name,
    dateLabel,
    scopeLabel: categoryId ? groups[0]?.name ?? tr(categories[0].nameI18n, "es") : null,
    allergens: allergens.map((a) => ({ code: a.code, name: tr(a.nameI18n, "es"), short: ALLERGEN_SHORT_ES[a.code] ?? tr(a.nameI18n, "es") })),
    categories: groups,
  });
  const date = t.toISOString().slice(0, 10);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="alergenos-${r.restaurant.slug}-${date}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
