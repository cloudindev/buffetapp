import { requireRestaurant } from "@/server/context";
import { PageHeader } from "@/components/backoffice/page-header";
import { computeBill } from "@/domain/bill";
import { now } from "@/server/clock";
import { getAdminT, type AdminT } from "@/i18n/admin";
import { StaffManager, type StaffRow } from "./staff-manager";

export async function generateMetadata() {
  const t = await getAdminT("staff");
  return { title: t("meta.title") };
}

const DAYS = 30;
const RECENT_ACTIONS = 5;

export default async function StaffPage({ params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const tr = await getAdminT("staff");
  const t = await now();
  const since = new Date(t.getTime() - DAYS * 86_400_000);

  const [staff, opened, paid] = await Promise.all([
    r.rdb.staffMember.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] }),
    r.rdb.tableSession.findMany({
      where: { openedAt: { gte: since }, openedByStaffId: { not: null } },
      select: { openedByStaffId: true, status: true, adults: true, children: true, infants: true },
    }),
    r.rdb.tableSession.findMany({
      where: { openedAt: { gte: since }, openedByStaffId: { not: null }, status: "PAID" },
      select: {
        openedByStaffId: true,
        adults: true,
        children: true,
        infants: true,
        adultPriceSnapshot: true,
        childPriceSnapshot: true,
        infantPriceSnapshot: true,
        menuNameSnapshot: true,
        vatRateSnapshot: true,
        orders: { where: { status: { not: "CANCELLED" } }, select: { items: { select: { productId: true, productName: true, productNumber: true, qty: true, unitPrice: true, priceMode: true, status: true } } } },
        extraCharges: { select: { id: true, label: true, amount: true, qty: true, voidedAt: true } },
        discounts: { select: { id: true, type: true, value: true, reason: true } },
      },
    }),
  ]);

  const stats = new Map<string, { tables: number; guests: number; revenue: number }>();
  const statOf = (id: string) => stats.get(id) ?? stats.set(id, { tables: 0, guests: 0, revenue: 0 }).get(id)!;
  for (const s of opened) {
    const st = statOf(s.openedByStaffId!);
    st.tables += 1;
    if (s.status !== "CANCELLED") st.guests += s.adults + s.children + s.infants;
  }
  for (const s of paid) {
    const bill = computeBill({ session: s, items: s.orders.flatMap((o) => o.items), extras: s.extraCharges, discounts: s.discounts });
    statOf(s.openedByStaffId!).revenue += bill.total;
  }

  const recent = await Promise.all(
    staff.map((s) =>
      r.rdb.auditLog.findMany({
        where: { actor: `staff:${s.id}` },
        orderBy: { createdAt: "desc" },
        take: RECENT_ACTIONS,
        select: { id: true, action: true, createdAt: true, data: true },
      }),
    ),
  );

  const rows: StaffRow[] = staff.map((s, i) => ({
    id: s.id,
    name: s.name,
    role: s.role,
    color: s.color,
    canDiscount: s.canDiscount,
    active: s.active,
    createdAt: s.createdAt.toISOString(),
    stats: stats.get(s.id) ?? { tables: 0, guests: 0, revenue: 0 },
    recent: recent[i].map((a) => ({ id: a.id, label: tr.has(`audit.${a.action}`) ? tr(`audit.${a.action}`) : a.action, detail: auditDetail(tr, a.data), at: a.createdAt.toISOString() })),
  }));

  return (
    <>
      <PageHeader
        title={tr("meta.title")}
        description={tr("header.description")}
      />
      <StaffManager restaurantId={r.restaurant.id} slug={r.restaurant.slug} currency={r.restaurant.currency} staff={rows} days={DAYS} serverNow={t.getTime()} />
    </>
  );
}

/** A short hint from the audit payload (table code, amount…), when there is one. */
function auditDetail(t: AdminT, data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const table = d.table ?? d.tableCode;
  if (typeof table === "string") return t("auditDetail.table", { table });
  if (typeof d.from === "string" && typeof d.to === "string") return `${d.from} → ${d.to}`;
  if (typeof d.into === "string" && typeof d.merged === "string") return `${d.merged} → ${d.into}`;
  if (Array.isArray(d.items) && typeof d.items[0] === "string") return d.items.length > 1 ? t("auditDetail.items", { first: d.items[0], more: d.items.length - 1 }) : d.items[0];
  if (typeof d.label === "string") return d.label;
  if (typeof d.reason === "string" && d.reason) return d.reason;
  return null;
}
