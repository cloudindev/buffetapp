import { requireRestaurant } from "@/server/context";
import { now } from "@/server/clock";
import { localParts } from "@/lib/time";
import { PageHeader } from "@/components/backoffice/page-header";
import { getAdminT } from "@/i18n/admin";
import { HolidaysManager } from "./holidays-manager";

export async function generateMetadata() {
  const t = await getAdminT("holidays");
  return { title: t("meta.title") };
}

export default async function HolidaysPage({ params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const [holidays, t] = await Promise.all([r.rdb.holiday.findMany({ orderBy: { date: "asc" } }), now()]);
  const today = localParts(t, r.restaurant.timezone).date;
  const tr = await getAdminT("holidays");
  return (
    <>
      <PageHeader title={tr("meta.title")} description={tr("header.description")} />
      <HolidaysManager restaurantId={r.restaurant.id} slug={r.restaurant.slug} today={today} holidays={holidays.map((h) => ({ id: h.id, date: h.date, name: h.name, scope: h.scope }))} />
    </>
  );
}
