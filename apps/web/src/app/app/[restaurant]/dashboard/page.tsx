import Link from "next/link";
import { ArrowRight, BellRing, CheckCircle2, Circle, Clock, Euro, Printer, Receipt, Soup, Users, UtensilsCrossed } from "lucide-react";
import { requireRestaurant } from "@/server/context";
import { prisma } from "@/server/db";
import { now } from "@/server/clock";
import { PageHeader } from "@/components/backoffice/page-header";
import { LiveRefresh } from "@/components/backoffice/live-refresh";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { computeBill } from "@/domain/bill";
import { formatMoney } from "@/lib/money";
import { addDays, localParts, zonedToUtc } from "@/lib/time";
import { AUDIT_LABELS } from "@/server/audit";
import { isPrinterOnline } from "@/server/services/printing";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ params }: { params: Promise<{ restaurant: string }> }) {
  const { restaurant: slug } = await params;
  const r = await requireRestaurant(slug);
  const rid = r.restaurant.id;
  const tz = r.restaurant.timezone;
  const t = await now();
  // Service day runs from 05:00 to 05:00 local time
  let day = localParts(t, tz).date;
  if (localParts(t, tz).minutes < 300) day = addDays(day, -1);
  const from = zonedToUtc(day, "05:00", tz);
  const to = zonedToUtc(addDays(day, 1), "05:00", tz);

  const [tables, openSessions, todaySessions, calls, printers, audit, counts] = await Promise.all([
    prisma.table.count({ where: { restaurantId: rid, active: true } }),
    prisma.tableSession.findMany({ where: { restaurantId: rid, status: { in: ["OPEN", "BILL_REQUESTED"] } }, include: { table: true, orders: { select: { sentAt: true } } }, orderBy: { openedAt: "asc" } }),
    prisma.tableSession.findMany({ where: { restaurantId: rid, openedAt: { gte: from, lt: to }, status: { not: "CANCELLED" } }, include: { orders: { include: { items: true } }, extraCharges: true, discounts: true, payments: true } }),
    prisma.waiterCall.count({ where: { restaurantId: rid, status: "PENDING" } }),
    prisma.printer.findMany({ where: { restaurantId: rid, active: true }, include: { printAgent: true } }),
    prisma.auditLog.findMany({ where: { restaurantId: rid }, orderBy: { createdAt: "desc" }, take: 12 }),
    Promise.all([
      prisma.product.count({ where: { restaurantId: rid } }),
      prisma.buffetMenu.count({ where: { restaurantId: rid, active: true, priceRules: { some: {} } } }),
      prisma.staffMember.count({ where: { restaurantId: rid, active: true } }),
      prisma.device.count({ where: { restaurantId: rid, revokedAt: null } }),
      prisma.printer.count({ where: { restaurantId: rid } }),
      prisma.holiday.count({ where: { restaurantId: rid } }),
    ]),
  ]);

  let revenue = 0;
  let paid = 0;
  let guests = 0;
  let dishes = 0;
  let rounds = 0;
  const productCount = new Map<string, { name: string; qty: number }>();
  for (const s of todaySessions) {
    const items = s.orders.flatMap((o) => (o.status === "CANCELLED" ? [] : o.items.filter((i) => i.status !== "CANCELLED")));
    const b = computeBill({ session: s, items, extras: s.extraCharges, discounts: s.discounts, payments: s.payments });
    revenue += b.total;
    paid += b.paid;
    guests += s.adults + s.children + s.infants;
    rounds += s.orders.filter((o) => o.status !== "CANCELLED").length;
    for (const i of items) {
      if (i.categoryKind === "FOOD") dishes += i.qty;
      const k = i.productName;
      productCount.set(k, { name: k, qty: (productCount.get(k)?.qty ?? 0) + i.qty });
    }
  }
  const top = [...productCount.values()].sort((a, b) => b.qty - a.qty).slice(0, 6);
  const guestsNow = openSessions.reduce((s, x) => s + x.adults + x.children + x.infants, 0);
  const offline = (await Promise.all(printers.map(async (p) => ((await isPrinterOnline(p)) ? null : p.name)))).filter(Boolean) as string[];
  const [nProducts, nMenus, nStaff, nDevices, nPrinters, nHolidays] = counts;
  const base = `/app/${slug}`;
  const checklist = [
    { done: tables > 0, label: "Crea tus mesas y descarga los QR", href: `${base}/tables` },
    { done: nProducts > 0, label: "Sube tu carta con fotos y alérgenos", href: `${base}/menu` },
    { done: nMenus > 0, label: "Configura menús y franjas de precio", href: `${base}/buffet-menus` },
    { done: nHolidays > 0, label: "Revisa los festivos", href: `${base}/holidays` },
    { done: nStaff > 0, label: "Da de alta a tu equipo con PIN", href: `${base}/staff` },
    { done: nDevices > 0, label: "Empareja tablets (mesa, camarero, cocina, caja)", href: `${base}/devices` },
    { done: nPrinters > 0, label: "Conecta la impresora de comandas", href: `${base}/printing` },
  ];
  const pending = checklist.filter((c) => !c.done).length;
  const minutesSince = (d: Date) => Math.max(0, Math.round((t.getTime() - d.getTime()) / 60_000));

  return (
    <>
      <LiveRefresh restaurantId={rid} />
      <PageHeader
        title="Dashboard"
        description={`Servicio de hoy en ${r.restaurant.name}. Se actualiza en tiempo real.`}
        actions={
          <>
            <Button asChild variant="secondary"><Link href={`/staff?r=${rid}`} target="_blank">Abrir tablet de camarero</Link></Button>
            <Button asChild variant="secondary"><Link href={`${base}/floor`}>Plano de sala</Link></Button>
          </>
        }
      />

      {(calls > 0 || offline.length > 0) && (
        <div className="mb-6 flex flex-wrap gap-3">
          {calls > 0 && <Badge variant="danger" className="px-3 py-1.5 text-sm"><BellRing className="size-4" />{calls} aviso{calls > 1 ? "s" : ""} de mesa pendiente{calls > 1 ? "s" : ""}</Badge>}
          {offline.map((n) => <Badge key={n} variant="warning" className="px-3 py-1.5 text-sm"><Printer className="size-4" />Impresora {n} sin conexión</Badge>)}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi icon={<UtensilsCrossed />} label="Mesas abiertas" value={`${openSessions.length} / ${tables}`} hint={`${guestsNow} comensales ahora`} testid="kpi-open" />
        <Kpi icon={<Euro />} label="Facturación hoy" value={formatMoney(revenue)} hint={`${formatMoney(paid)} cobrado`} testid="kpi-revenue" />
        <Kpi icon={<Users />} label="Comensales hoy" value={String(guests)} hint={guests ? `${formatMoney(Math.round(revenue / guests))} por comensal` : "—"} testid="kpi-guests" />
        <Kpi icon={<Soup />} label="Platos hoy" value={String(dishes)} hint={`${rounds} rondas · ${guests ? (dishes / guests).toFixed(1) : "0"} por comensal`} testid="kpi-dishes" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="surface-card p-5 lg:col-span-2">
          <h2 className="mb-4 font-display text-xl">Mesas en servicio</h2>
          {openSessions.length === 0 ? (
            <p className="py-8 text-center text-muted">No hay mesas abiertas ahora mismo.</p>
          ) : (
            <div className="divide-y divide-border">
              {openSessions.map((s) => {
                const last = s.orders.reduce<Date | null>((m, o) => (!m || o.sentAt > m ? o.sentAt : m), null);
                return (
                  <div key={s.id} className="flex items-center gap-4 py-3">
                    <span className="grid size-12 place-items-center rounded-xl bg-accent-soft font-display text-lg text-accent">{s.table.code}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{s.menuNameSnapshot} · {s.adults + s.children + s.infants} pax</p>
                      <p className="text-xs text-muted">{s.orders.length} rondas{last ? ` · última hace ${minutesSince(last)} min` : ""}</p>
                    </div>
                    <span className="flex items-center gap-1 text-sm text-muted"><Clock className="size-4" />{minutesSince(s.openedAt)} min</span>
                    {s.status === "BILL_REQUESTED" && <Badge variant="warning"><Receipt className="size-3" />Cuenta</Badge>}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-6">
          {pending > 0 && (
            <div className="surface-card p-5" data-testid="onboarding-checklist">
              <h2 className="font-display text-xl">Puesta en marcha</h2>
              <p className="mb-3 text-sm text-muted">{checklist.length - pending} de {checklist.length} pasos completados</p>
              <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-surface-3"><div className="h-full rounded-full bg-accent" style={{ width: `${((checklist.length - pending) / checklist.length) * 100}%` }} /></div>
              <ul className="space-y-1">
                {checklist.map((c) => (
                  <li key={c.href}>
                    <Link href={c.href} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-surface-2">
                      {c.done ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4 text-subtle" />}
                      <span className={c.done ? "text-muted line-through" : ""}>{c.label}</span>
                      {!c.done && <ArrowRight className="ml-auto size-4 text-muted" />}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="surface-card p-5">
            <h2 className="mb-3 font-display text-xl">Más pedidos hoy</h2>
            {top.length === 0 ? <p className="text-sm text-muted">Sin pedidos todavía.</p> : (
              <ol className="space-y-2">
                {top.map((p, i) => (
                  <li key={p.name} className="flex items-center gap-3 text-sm">
                    <span className="tabular w-5 text-subtle">{i + 1}</span>
                    <span className="flex-1 truncate">{p.name}</span>
                    <span className="tabular font-medium">{p.qty}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="surface-card p-5">
            <h2 className="mb-3 font-display text-xl">Actividad</h2>
            {audit.length === 0 ? <p className="text-sm text-muted">Sin actividad.</p> : (
              <ul className="space-y-2 text-sm">
                {audit.map((a) => (
                  <li key={a.id} className="flex gap-2">
                    <span className="tabular w-11 shrink-0 text-subtle">{a.createdAt.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: tz })}</span>
                    <span className="min-w-0"><b className="font-medium">{a.actorName}</b> <span className="text-muted">{(AUDIT_LABELS[a.action] ?? a.action).toLowerCase()}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </>
  );
}

function Kpi({ icon, label, value, hint, testid }: { icon: React.ReactNode; label: string; value: string; hint: string; testid: string }) {
  return (
    <div className="surface-card p-5" data-testid={testid}>
      <div className="flex items-center gap-2 text-sm text-muted [&_svg]:size-4">{icon}{label}</div>
      <p className="tabular mt-2 font-display text-3xl">{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
}
