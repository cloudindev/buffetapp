import QRCode from "qrcode";
import { requireRestaurant } from "@/server/context";
import { PageHeader } from "@/components/backoffice/page-header";
import { tableQrUrl, nfcSunUrlTemplate } from "@/lib/urls";
import { planOf } from "@/server/services/plan";
import { TablesManager } from "./tables-manager";

export const metadata = { title: "Mesas y QR" };

export default async function TablesPage({ params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const [zones, tables, plan] = await Promise.all([
    r.rdb.zone.findMany({ orderBy: { sortOrder: "asc" } }),
    r.rdb.table.findMany({ orderBy: [{ prefix: "asc" }, { number: "asc" }], include: { sessions: { where: { status: { in: ["OPEN", "BILL_REQUESTED"] } }, select: { id: true, status: true } } } }),
    planOf(r.organization.id),
  ]);
  const rows = await Promise.all(
    tables.map(async (t) => ({
      id: t.id,
      code: t.code,
      prefix: t.prefix,
      number: t.number,
      seats: t.seats,
      zoneId: t.zoneId,
      shape: t.shape,
      active: t.active,
      qrUrl: tableQrUrl(t.qrToken),
      qrSvg: await QRCode.toString(tableQrUrl(t.qrToken), { type: "svg", margin: 1, color: { dark: "#F4F1EA", light: "#00000000" } }),
      qrRotatedAt: t.qrRotatedAt.toISOString(),
      nfcMode: t.nfcMode,
      nfcUid: t.nfcUid,
      openStatus: t.sessions[0]?.status ?? null,
    })),
  );
  return (
    <>
      <PageHeader title="Mesas y QR" description="Crea las mesas de cada zona. Cada mesa tiene su QR (y su etiqueta NFC) para que los comensales se unan con el móvil cuando el camarero la abra." />
      <TablesManager
        restaurantId={r.restaurant.id}
        slug={r.restaurant.slug}
        zones={zones.map((z) => ({ id: z.id, name: z.name }))}
        tables={rows}
        tableLimit={plan.limits.tables}
        nfcSunAllowed={plan.limits.nfcSun}
        nfcTemplate={nfcSunUrlTemplate(r.restaurant.slug)}
      />
    </>
  );
}
