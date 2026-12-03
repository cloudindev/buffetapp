import { requireRestaurant } from "@/server/context";
import { now } from "@/server/clock";
import { can } from "@/lib/permissions";
import { computeBill } from "@/domain/bill";
import { PageHeader } from "@/components/backoffice/page-header";
import { LiveRefresh } from "@/components/backoffice/live-refresh";
import { getAdminT } from "@/i18n/admin";
import { FloorPlan, type FloorTableData } from "./floor-plan";

export async function generateMetadata() {
  const t = await getAdminT("floor");
  return { title: t("meta.title") };
}

export default async function FloorPage({ params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const rid = r.restaurant.id;
  const t = await now();
  const tr = await getAdminT("floor");
  const [zones, tables, sessions, calls, kiosks, staff] = await Promise.all([
    r.rdb.zone.findMany({ orderBy: { sortOrder: "asc" } }),
    r.rdb.table.findMany({ where: { active: true }, orderBy: [{ prefix: "asc" }, { number: "asc" }] }),
    r.rdb.tableSession.findMany({
      where: { status: { in: ["OPEN", "BILL_REQUESTED"] } },
      include: {
        table: { select: { code: true } },
        orders: { include: { items: true }, orderBy: { sentAt: "desc" } },
        extraCharges: true,
        discounts: true,
        payments: true,
        devices: { where: { revokedAt: null }, orderBy: { joinedAt: "asc" } },
      },
    }),
    r.rdb.waiterCall.findMany({ where: { status: { not: "RESOLVED" } }, orderBy: { createdAt: "asc" } }),
    r.rdb.device.findMany({ where: { type: "KIOSK", revokedAt: null, assignedTableId: { not: null } }, select: { id: true, name: true, assignedTableId: true, lastSeenAt: true, battery: true } }),
    r.rdb.staffMember.findMany({ select: { id: true, name: true } }),
  ]);
  const staffName = new Map(staff.map((s) => [s.id, s.name]));
  const byTable = new Map<string, (typeof sessions)[number]>();
  for (const s of sessions) {
    byTable.set(s.tableId, s);
    for (const m of s.mergedTableIds) if (!byTable.has(m)) byTable.set(m, s);
  }

  const data: FloorTableData[] = tables.map((tb) => {
    const s = byTable.get(tb.id);
    let session: FloorTableData["session"] = null;
    if (s) {
      const live = s.orders.filter((o) => o.status !== "CANCELLED");
      const items = live.flatMap((o) => o.items.filter((i) => i.status !== "CANCELLED"));
      const bill = computeBill({ session: s, items, extras: s.extraCharges, discounts: s.discounts, payments: s.payments });
      session = {
        id: s.id,
        status: s.status,
        merged: s.tableId !== tb.id,
        hostCode: s.table.code,
        adults: s.adults,
        children: s.children,
        infants: s.infants,
        menu: s.menuNameSnapshot,
        priceLabel: s.priceLabelSnapshot,
        openedAt: s.openedAt.toISOString(),
        openedById: s.openedByStaffId,
        openedBy: s.openedByStaffId ? staffName.get(s.openedByStaffId) ?? null : null,
        rounds: live.filter((o) => !o.sentByStaffId).length,
        lastRoundAt: live[0]?.sentAt.toISOString() ?? null,
        dishes: items.filter((i) => i.categoryKind === "FOOD").reduce((a, i) => a + i.qty, 0),
        pendingItems: items.filter((i) => i.status === "PENDING" || i.status === "PREPARING").reduce((a, i) => a + i.qty, 0),
        readyItems: items.filter((i) => i.status === "READY").reduce((a, i) => a + i.qty, 0),
        total: bill.total,
        paid: bill.paid,
        devices: s.devices.map((d) => ({ id: d.id, kind: d.kind, nickname: d.nickname, emoji: d.emoji, joinedVia: d.joinedVia, joinedAt: d.joinedAt.toISOString(), lastSeenAt: d.lastSeenAt.toISOString() })),
      };
    }
    return {
      id: tb.id,
      code: tb.code,
      zoneId: tb.zoneId,
      seats: tb.seats,
      shape: tb.shape,
      posX: tb.posX,
      posY: tb.posY,
      session,
      calls: s ? calls.filter((c) => c.sessionId === s.id).map((c) => ({ id: c.id, reason: c.reason, status: c.status, createdAt: c.createdAt.toISOString() })) : [],
      kiosks: kiosks.filter((k) => k.assignedTableId === tb.id).map((k) => ({ id: k.id, name: k.name, battery: k.battery, online: !!k.lastSeenAt && t.getTime() - k.lastSeenAt.getTime() < 3 * 60_000 })),
    };
  });

  return (
    <>
      <LiveRefresh restaurantId={rid} />
      <PageHeader title={tr("header.title")} description={tr("header.description")} />
      <FloorPlan
        restaurantId={rid}
        slug={r.restaurant.slug}
        timezone={r.restaurant.timezone}
        serverNow={t.getTime()}
        canEdit={can(r.role, "restaurant.manage")}
        canReports={can(r.role, "reports.view")}
        zones={zones.map((z) => ({ id: z.id, name: z.name }))}
        tables={data}
      />
    </>
  );
}
