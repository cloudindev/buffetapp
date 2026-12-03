import { ShieldAlert } from "lucide-react";
import { requireRestaurant } from "@/server/context";
import { now } from "@/server/clock";
import { can } from "@/lib/permissions";
import { buildReport, resolveRange, staffSessions, REPORT_TABS, type ReportTab } from "@/server/services/reports";
import { PageHeader } from "@/components/backoffice/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { getAdminT } from "@/i18n/admin";
import { ReportsView } from "./reports-view";

export async function generateMetadata() {
  const t = await getAdminT("reports");
  return { title: t("meta.title") };
}

type SP = { tab?: string; preset?: string; from?: string; to?: string; staff?: string };

export default async function ReportsPage({ params, searchParams }: { params: Promise<{ restaurant: string }>; searchParams: Promise<SP> }) {
  const [{ restaurant: slug }, sp] = await Promise.all([params, searchParams]);
  const r = await requireRestaurant(slug);
  if (!can(r.role, "reports.view")) {
    const t = await getAdminT("reports");
    return (
      <>
        <PageHeader title={t("title")} />
        <EmptyState icon={<ShieldAlert />} title={t("noAccess.title")} description={t("noAccess.description")} />
      </>
    );
  }
  const tz = r.restaurant.timezone;
  const rid = r.restaurant.id;
  const { current, previous, today } = resolveRange({ preset: one(sp.preset), from: one(sp.from), to: one(sp.to) }, tz, await now());
  const tab: ReportTab = (REPORT_TABS as readonly string[]).includes(one(sp.tab) ?? "") ? (one(sp.tab) as ReportTab) : one(sp.staff) ? "staff" : "sales";
  const staffId = one(sp.staff) ?? null;

  const [report, prev, sessions] = await Promise.all([
    buildReport(r.rdb, rid, tz, current),
    buildReport(r.rdb, rid, tz, previous),
    staffId ? staffSessions(r.rdb, rid, staffId, current) : Promise.resolve(null),
  ]);
  const staffKnown = staffId ? await r.rdb.staffMember.findFirst({ where: { id: staffId }, select: { id: true, name: true, role: true, active: true } }) : null;

  return (
    <ReportsView
      key={`${current.from}:${current.to}`}
      restaurantId={rid}
      slug={r.restaurant.slug}
      restaurantName={r.restaurant.name}
      timezone={tz}
      today={today}
      initialTab={tab}
      report={report}
      previous={prev}
      staff={staffKnown ? { ...staffKnown, sessions: sessions ?? [] } : null}
      staffNotFound={!!staffId && !staffKnown}
    />
  );
}

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}
