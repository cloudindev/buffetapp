import { requireRestaurant } from "@/server/context";
import { PageHeader } from "@/components/backoffice/page-header";
import { now } from "@/server/clock";
import { appUrl } from "@/lib/urls";
import { getAdminT } from "@/i18n/admin";
import { DevicesManager, type DeviceRow, type PendingCode } from "./devices-manager";

export async function generateMetadata() {
  const t = await getAdminT("devices");
  return { title: t("meta.title") };
}

const ONLINE_MS = 60_000;

export default async function DevicesPage({ params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const tr = await getAdminT("devices");
  const t = await now();
  const [devices, codes, tables, stations] = await Promise.all([
    r.rdb.device.findMany({ where: { revokedAt: null }, include: { assignedTable: { select: { code: true } }, kdsStation: { select: { name: true } } }, orderBy: [{ type: "asc" }, { name: "asc" }] }),
    r.rdb.pairingCode.findMany({ where: { target: "DEVICE", usedAt: null, expiresAt: { gt: t } }, orderBy: { createdAt: "desc" } }),
    r.rdb.table.findMany({ where: { active: true }, orderBy: [{ prefix: "asc" }, { number: "asc" }], select: { id: true, code: true } }),
    r.rdb.kdsStation.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  const tableCode = new Map(tables.map((x) => [x.id, x.code]));
  const stationName = new Map(stations.map((x) => [x.id, x.name]));

  const rows: DeviceRow[] = devices.map((d) => ({
    id: d.id,
    type: d.type,
    name: d.name,
    mode: d.mode,
    assignedTableId: d.assignedTableId,
    tableCode: d.assignedTable?.code ?? null,
    kdsStationId: d.kdsStationId,
    stationName: d.kdsStation?.name ?? null,
    pairedAt: d.pairedAt.toISOString(),
    lastSeenAt: d.lastSeenAt?.toISOString() ?? null,
    online: !!d.lastSeenAt && t.getTime() - d.lastSeenAt.getTime() < ONLINE_MS,
    battery: d.battery,
    charging: d.charging,
    appVersion: d.appVersion,
  }));
  const pending: PendingCode[] = codes.map((c) => ({
    id: c.id,
    code: c.code,
    deviceType: c.deviceType,
    deviceName: c.deviceName,
    mode: c.mode,
    tableCode: c.assignedTableId ? (tableCode.get(c.assignedTableId) ?? null) : null,
    stationName: c.kdsStationId ? (stationName.get(c.kdsStationId) ?? null) : null,
    expiresAt: c.expiresAt.toISOString(),
  }));

  return (
    <>
      <PageHeader
        title={tr("meta.title")}
        description={tr("header.description")}
      />
      <DevicesManager
        restaurantId={r.restaurant.id}
        devices={rows}
        pending={pending}
        tables={tables}
        stations={stations}
        pairHost={appUrl().replace(/^https?:\/\//, "")}
        serverNow={t.getTime()}
      />
    </>
  );
}
