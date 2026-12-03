import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Smartphone, Tablet } from "lucide-react";
import { requireRestaurant } from "@/server/context";
import { now } from "@/server/clock";
import { computeBill } from "@/domain/bill";
import { can } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";
import { formatLocal } from "@/lib/time";
import { sessionTimeline } from "@/server/services/reports";
import { getAdminLocale, getAdminT, type AdminT } from "@/i18n/admin";
import { ADMIN_INTL_LOCALE } from "@/i18n/admin-config";
import { PageHeader } from "@/components/backoffice/page-header";
import { LiveRefresh } from "@/components/backoffice/live-refresh";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SessionTimeline } from "../../timeline";

export async function generateMetadata() {
  const t = await getAdminT("floor");
  return { title: t("meta.sessionTitle") };
}

const STATUS_VARIANT: Record<string, "accent" | "warning" | "success" | "danger"> = { OPEN: "accent", BILL_REQUESTED: "warning", PAID: "success", CANCELLED: "danger" };

/** Translated label of `prefix.<value>`, or the raw value when there is no key for it. */
const label = (t: AdminT, prefix: string, value: string) => (t.has(`${prefix}.${value}`) ? t(`${prefix}.${value}`) : value);

function duration(t: AdminT, from: Date, to: Date) {
  const m = Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));
  return m < 60 ? t("session.duration.minutes", { m }) : t("session.duration.hours", { h: Math.floor(m / 60), mm: String(m % 60).padStart(2, "0") });
}

export default async function SessionPage({ params, searchParams }: { params: Promise<{ restaurant: string; sessionId: string }>; searchParams: Promise<{ from?: string }> }) {
  const [{ restaurant: slug, sessionId }, sp] = await Promise.all([params, searchParams]);
  const r = await requireRestaurant(slug);
  const [tr, locale] = await Promise.all([getAdminT("floor"), getAdminLocale()]);
  const tc = await getAdminT("common");
  const intl = ADMIN_INTL_LOCALE[locale];
  const tz = r.restaurant.timezone;
  const s = await r.rdb.tableSession.findFirst({
    where: { id: sessionId },
    include: {
      table: { select: { code: true } },
      orders: { include: { items: true }, orderBy: { roundNumber: "asc" } },
      extraCharges: true,
      discounts: true,
      payments: true,
      devices: { orderBy: { joinedAt: "asc" } },
      waiterCalls: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!s) notFound();
  const [timeline, staff, t] = await Promise.all([sessionTimeline(r.rdb, s.id), r.rdb.staffMember.findMany({ select: { id: true, name: true } }), now()]);
  const names = new Map(staff.map((x) => [x.id, x.name]));
  const items = s.orders.flatMap((o) => (o.status === "CANCELLED" ? [] : o.items.filter((i) => i.status !== "CANCELLED")));
  const bill = computeBill({ session: s, items, extras: s.extraCharges, discounts: s.discounts, payments: s.payments });
  const st = STATUS_VARIANT[s.status] ? { label: tr(`session.status.${s.status}`), variant: STATUS_VARIANT[s.status] } : { label: tr("session.status.OPEN"), variant: STATUS_VARIANT.OPEN };
  const live = s.status === "OPEN" || s.status === "BILL_REQUESTED";
  const back = sp.from === "reports" ? { href: `/app/${slug}/reports?tab=staff${s.openedByStaffId ? `&staff=${s.openedByStaffId}` : ""}`, label: tr("session.backReports") } : { href: `/app/${slug}/floor`, label: tr("session.backFloor") };
  const closer = [...timeline].reverse().find((e) => e.action === "session.pay" || e.action === "session.cancel")?.actor;
  const fmt = (d: Date) => formatLocal(d, tz, intl, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const time = (d: Date) => formatLocal(d, tz, intl);
  const employee = (id: string) => names.get(id) ?? tr("session.employee");

  return (
    <>
      {live && <LiveRefresh restaurantId={r.restaurant.id} />}
      <Link href={back.href} className="mb-3 inline-flex items-center gap-1 pl-12 text-sm text-muted hover:text-text md:pl-0">
        <ArrowLeft className="size-4" /> {back.label}
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {tr("tableCode", { code: s.table.code })}
            <Badge variant={st.variant} className="text-sm" data-testid="session-status">
              {st.label}
            </Badge>
          </span>
        }
        description={`${s.menuNameSnapshot}${s.priceLabelSnapshot ? ` · ${s.priceLabelSnapshot}` : ""} · ${tr("session.openedOn", { date: fmt(s.openedAt) })}`}
        actions={
          can(r.role, "reports.view") && s.openedByStaffId ? (
            <Button asChild variant="secondary">
              <Link href={`/app/${slug}/reports?tab=staff&staff=${s.openedByStaffId}`}>{tr("session.reportOf", { name: names.get(s.openedByStaffId) ?? tr("session.waiterFallback") })}</Link>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <section className="surface-card grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
            <Info label={tr("session.guests")} value={String(s.adults + s.children + s.infants)} hint={tr("session.guestsHint", { adults: s.adults, children: s.children, infants: s.infants })} />
            <Info label={tr("session.durationLabel")} value={duration(tr, s.openedAt, s.closedAt ?? t)} hint={s.closedAt ? tr("session.closedAt", { date: fmt(s.closedAt) }) : tr("session.ongoing")} />
            <Info label={tr("session.openedBy")} value={s.openedByStaffId ? employee(s.openedByStaffId) : tr("backoffice")} hint={fmt(s.openedAt)} />
            <Info label={tr("session.closedBy")} value={s.closedByStaffId ? employee(s.closedByStaffId) : s.closedAt ? closer ?? tr("backoffice") : "—"} hint={s.closedAt ? fmt(s.closedAt) : "—"} />
          </section>

          <section className="surface-card p-5">
            <h2 className="mb-4 font-display text-xl">{tr("session.rounds")}</h2>
            {s.orders.length === 0 ? (
              <p className="text-sm text-muted">{tr("session.noRounds")}</p>
            ) : (
              <div className="space-y-4">
                {s.orders.map((o) => (
                  <div key={o.id} className="rounded-xl border border-border p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                      <b className="font-medium">{o.sentByStaffId ? tr("session.addedByWaiter") : tr("session.round", { n: o.roundNumber })}</b>
                      <span className="tabular text-muted">{time(o.sentAt)}</span>
                      {o.sentByStaffId && <span className="text-xs text-muted">· {employee(o.sentByStaffId)}</span>}
                      {o.status === "CANCELLED" && <Badge variant="danger">{tr("session.cancelled")}</Badge>}
                      <span className="ml-auto font-mono text-xs text-subtle">{o.shortCode}</span>
                    </div>
                    <ul className="divide-y divide-border text-sm">
                      {o.items.map((i) => (
                        <li key={i.id} className={`flex items-center gap-3 py-1.5 ${i.status === "CANCELLED" ? "text-subtle line-through" : ""}`}>
                          <span className="tabular w-8 text-muted">{i.qty}×</span>
                          <span className="flex-1">
                            {i.productNumber != null ? `${i.productNumber} · ` : ""}
                            {i.productName}
                            {i.note && <span className="block text-xs text-muted">“{i.note}”</span>}
                          </span>
                          {i.priceMode !== "INCLUDED" && i.unitPrice > 0 && <span className="tabular text-xs text-muted">{formatMoney(i.unitPrice * i.qty)}</span>}
                          <Badge variant={i.status === "CANCELLED" ? "danger" : i.status === "SERVED" ? "success" : i.status === "READY" ? "info" : "neutral"}>{label(tr, "session.itemStatus", i.status)}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="surface-card p-5">
            <h2 className="mb-4 font-display text-xl">{tr("session.timeline")}</h2>
            <SessionTimeline entries={timeline} timezone={tz} />
          </section>
        </div>

        <div className="space-y-6">
          <section className="surface-card p-5">
            <h2 className="mb-4 font-display text-xl">{tr("session.bill")}</h2>
            <ul className="space-y-1.5 text-sm">
              {bill.lines.map((l, i) => (
                <li key={i} className="flex gap-3">
                  <span className="tabular w-8 text-muted">{l.qty}×</span>
                  <span className="flex-1">{l.label}</span>
                  <span className="tabular">{formatMoney(l.total)}</span>
                </li>
              ))}
              {bill.discounts.map((d) => (
                <li key={d.id} className="flex gap-3 text-warning">
                  <span className="w-8" />
                  <span className="flex-1">{d.label}</span>
                  <span className="tabular">−{formatMoney(d.amount)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-baseline justify-between border-t border-border pt-3">
              <span className="text-muted">{tc("total")}</span>
              <span className="tabular font-display text-2xl" data-testid="session-total">
                {formatMoney(bill.total)}
              </span>
            </div>
            <p className="mt-1 text-right text-xs text-subtle">
              {tr("session.vat", { rate: String(bill.vatRate), amount: formatMoney(bill.vatAmount) })}
            </p>
            {s.payments.length > 0 && (
              <ul className="mt-4 space-y-1 border-t border-border pt-3 text-sm">
                {s.payments.map((p) => (
                  <li key={p.id} className="flex gap-2">
                    <span className="flex-1 text-muted">
                      {label(tr, "session.method", p.method)} · {p.staffId ? employee(p.staffId) : tr("backoffice")} · {time(p.paidAt)}
                    </span>
                    <span className="tabular">{formatMoney(p.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface-card p-5">
            <h2 className="mb-4 font-display text-xl">{tr("session.devices")}</h2>
            {s.devices.length === 0 ? (
              <p className="text-sm text-muted">{tr("session.noDevices")}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {s.devices.map((d) => (
                  <li key={d.id} className="flex items-center gap-2">
                    {d.kind === "KIOSK" ? <Tablet className="size-4 text-muted" /> : <Smartphone className="size-4 text-muted" />}
                    <span className="flex-1 truncate">
                      {d.emoji ? `${d.emoji} ` : ""}
                      {d.nickname ?? (d.kind === "KIOSK" ? tr("join.KIOSK") : tr("diner"))}
                      <span className="block text-xs text-subtle">
                        {label(tr, "join", d.joinedVia)} · {time(d.joinedAt)}
                      </span>
                    </span>
                    {d.revokedAt ? <Badge>{tr("session.disconnected")}</Badge> : <Badge variant="success">{tc("active")}</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {s.waiterCalls.length > 0 && (
            <section className="surface-card p-5">
              <h2 className="mb-4 font-display text-xl">{tr("session.calls")}</h2>
              <ul className="space-y-2 text-sm">
                {s.waiterCalls.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <span className="flex-1">
                      {label(tr, "session.callReason", c.reason)}
                      <span className="block text-xs text-subtle">
                        {time(c.createdAt)}
                        {c.resolvedAt
                          ? ` · ${c.resolvedByStaffId ? tr("session.callResolved", { duration: duration(tr, c.createdAt, c.resolvedAt), name: names.get(c.resolvedByStaffId) ?? tr("session.employeeLower") }) : tr("session.callAutoClosed")}`
                          : ""}
                      </span>
                    </span>
                    {c.status !== "RESOLVED" ? (
                      <Badge variant="danger">{tr("session.callPending")}</Badge>
                    ) : c.resolvedByStaffId ? (
                      <Badge variant="success">{tr("session.callAttended")}</Badge>
                    ) : (
                      <Badge>{tr("session.callClosed")}</Badge>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function Info({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="tabular mt-0.5 font-display text-xl">{value}</p>
      {hint && <p className="text-xs text-subtle">{hint}</p>}
    </div>
  );
}
