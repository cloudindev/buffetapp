import { requireRestaurant } from "@/server/context";
import { now } from "@/server/clock";
import { localParts } from "@/lib/time";
import { PageHeader } from "@/components/backoffice/page-header";
import { HolidaysManager } from "./holidays-manager";

export const metadata = { title: "Festivos" };

export default async function HolidaysPage({ params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const [holidays, t] = await Promise.all([r.rdb.holiday.findMany({ orderBy: { date: "asc" } }), now()]);
  const today = localParts(t, r.restaurant.timezone).date;
  return (
    <>
      <PageHeader title="Festivos" description="Los días festivos y sus vísperas pueden tener un precio de buffet distinto. Configura aquí el calendario de tu local; las tarifas se ajustan en «Menús de buffet»." />
      <HolidaysManager restaurantId={r.restaurant.id} slug={r.restaurant.slug} today={today} holidays={holidays.map((h) => ({ id: h.id, date: h.date, name: h.name, scope: h.scope }))} />
    </>
  );
}
