import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Smartphone, Tablet } from "lucide-react";
import { requireRestaurant } from "@/server/context";
import { now } from "@/server/clock";
import { computeBill } from "@/domain/bill";
import { can } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";
import { formatLocal } from "@/lib/time";
import { sessionTimeline, METHOD_LABEL, CALL_REASON_LABEL } from "@/server/services/reports";
import { PageHeader } from "@/components/backoffice/page-header";
import { LiveRefresh } from "@/components/backoffice/live-refresh";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SessionTimeline } from "../../timeline";

export const metadata = { title: "Ficha de mesa" };

const STATUS: Record<string, { label: string; variant: "accent" | "warning" | "success" | "danger" }> = {
  OPEN: { label: "Abierta", variant: "accent" },
  BILL_REQUESTED: { label: "Pide la cuenta", variant: "warning" },
  PAID: { label: "Cobrada", variant: "success" },
  CANCELLED: { label: "Anulada", variant: "danger" },
};
const ITEM_STATUS: Record<string, string> = { PENDING: "Pendiente", PREPARING: "Preparando", READY: "Listo", SERVED: "Servido", CANCELLED: "Anulado" };
const JOIN_LABEL: Record<string, string> = { KIOSK: "Tablet de mesa", QR_PIN: "QR + PIN", NFC_SUN: "NFC", STAFF: "Camarero", CODE_PIN: "Código + PIN" };

function duration(from: Date, to: Date) {
  const m = Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}

export default async function SessionPage({ params, searchParams }: { params: Promise<{ restaurant: string; sessionId: string }>; searchParams: Promise<{ from?: string }> }) {
  const [{ restaurant: slug, sessionId }, sp] = await Promise.all([params, searchParams]);
  const r = await requireRestaurant(slug);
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
  const st = STATUS[s.status] ?? STATUS.OPEN;
  const live = s.status === "OPEN" || s.status === "BILL_REQUESTED";
  const back = sp.from === "reports" ? { href: `/app/${slug}/reports?tab=staff${s.openedByStaffId ? `&staff=${s.openedByStaffId}` : ""}`, label: "Volver a informes" } : { href: `/app/${slug}/floor`, label: "Volver al plano" };
  const closer = [...timeline].reverse().find((e) => e.action === "session.pay" || e.action === "session.cancel")?.actor;
  const fmt = (d: Date) => formatLocal(d, tz, "es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <>
      {live && <LiveRefresh restaurantId={r.restaurant.id} />}
      <Link href={back.href} className="mb-3 inline-flex items-center gap-1 pl-12 text-sm text-muted hover:text-text md:pl-0">
        <ArrowLeft className="size-4" /> {back.label}
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            Mesa {s.table.code}
            <Badge variant={st.variant} className="text-sm" data-testid="session-status">
              {st.label}
            </Badge>
          </span>
        }
        description={`${s.menuNameSnapshot}${s.priceLabelSnapshot ? ` · ${s.priceLabelSnapshot}` : ""} · abierta el ${fmt(s.openedAt)}`}
        actions={
          can(r.role, "reports.view") && s.openedByStaffId ? (
            <Button asChild variant="secondary">
              <Link href={`/app/${slug}/reports?tab=staff&staff=${s.openedByStaffId}`}>Informe de {names.get(s.openedByStaffId) ?? "camarero"}</Link>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <section className="surface-card grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
            <Info label="Comensales" value={String(s.adults + s.children + s.infants)} hint={`${s.adults} adultos · ${s.children} niños · ${s.infants} bebés`} />
            <Info label="Duración" value={duration(s.openedAt, s.closedAt ?? t)} hint={s.closedAt ? `cerrada ${fmt(s.closedAt)}` : "en curso"} />
            <Info label="Abrió" value={s.openedByStaffId ? names.get(s.openedByStaffId) ?? "Empleado" : "Backoffice"} hint={fmt(s.openedAt)} />
            <Info label="Cerró" value={s.closedByStaffId ? names.get(s.closedByStaffId) ?? "Empleado" : s.closedAt ? closer ?? "Backoffice" : "—"} hint={s.closedAt ? fmt(s.closedAt) : "—"} />
          </section>

          <section className="surface-card p-5">
            <h2 className="mb-4 font-display text-xl">Rondas</h2>
            {s.orders.length === 0 ? (
              <p className="text-sm text-muted">No se ha enviado ninguna ronda.</p>
            ) : (
              <div className="space-y-4">
                {s.orders.map((o) => (
                  <div key={o.id} className="rounded-xl border border-border p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                      <b className="font-medium">{o.sentByStaffId ? "Añadido por camarero" : `Ronda ${o.roundNumber}`}</b>
                      <span className="tabular text-muted">{formatLocal(o.sentAt, tz)}</span>
                      {o.sentByStaffId && <span className="text-xs text-muted">· {names.get(o.sentByStaffId) ?? "Empleado"}</span>}
                      {o.status === "CANCELLED" && <Badge variant="danger">Anulada</Badge>}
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
                          <Badge variant={i.status === "CANCELLED" ? "danger" : i.status === "SERVED" ? "success" : i.status === "READY" ? "info" : "neutral"}>{ITEM_STATUS[i.status] ?? i.status}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="surface-card p-5">
            <h2 className="mb-4 font-display text-xl">Línea de tiempo</h2>
            <SessionTimeline entries={timeline} timezone={tz} />
          </section>
        </div>

        <div className="space-y-6">
          <section className="surface-card p-5">
            <h2 className="mb-4 font-display text-xl">Cuenta</h2>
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
              <span className="text-muted">Total</span>
              <span className="tabular font-display text-2xl" data-testid="session-total">
                {formatMoney(bill.total)}
              </span>
            </div>
            <p className="mt-1 text-right text-xs text-subtle">
              IVA {bill.vatRate}% incluido: {formatMoney(bill.vatAmount)}
            </p>
            {s.payments.length > 0 && (
              <ul className="mt-4 space-y-1 border-t border-border pt-3 text-sm">
                {s.payments.map((p) => (
                  <li key={p.id} className="flex gap-2">
                    <span className="flex-1 text-muted">
                      {METHOD_LABEL[p.method] ?? p.method} · {p.staffId ? names.get(p.staffId) ?? "Empleado" : "Backoffice"} · {formatLocal(p.paidAt, tz)}
                    </span>
                    <span className="tabular">{formatMoney(p.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface-card p-5">
            <h2 className="mb-4 font-display text-xl">Dispositivos</h2>
            {s.devices.length === 0 ? (
              <p className="text-sm text-muted">Ningún dispositivo se unió a esta mesa.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {s.devices.map((d) => (
                  <li key={d.id} className="flex items-center gap-2">
                    {d.kind === "KIOSK" ? <Tablet className="size-4 text-muted" /> : <Smartphone className="size-4 text-muted" />}
                    <span className="flex-1 truncate">
                      {d.emoji ? `${d.emoji} ` : ""}
                      {d.nickname ?? (d.kind === "KIOSK" ? "Tablet de mesa" : "Comensal")}
                      <span className="block text-xs text-subtle">
                        {JOIN_LABEL[d.joinedVia] ?? d.joinedVia} · {formatLocal(d.joinedAt, tz)}
                      </span>
                    </span>
                    {d.revokedAt ? <Badge>Desconectado</Badge> : <Badge variant="success">Activo</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {s.waiterCalls.length > 0 && (
            <section className="surface-card p-5">
              <h2 className="mb-4 font-display text-xl">Avisos al camarero</h2>
              <ul className="space-y-2 text-sm">
                {s.waiterCalls.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <span className="flex-1">
                      {CALL_REASON_LABEL[c.reason] ?? c.reason}
                      <span className="block text-xs text-subtle">
                        {formatLocal(c.createdAt, tz)}
                        {c.resolvedAt ? (c.resolvedByStaffId ? ` · atendido en ${duration(c.createdAt, c.resolvedAt)} por ${names.get(c.resolvedByStaffId) ?? "empleado"}` : " · cerrado al cerrar la mesa") : ""}
                      </span>
                    </span>
                    {c.status !== "RESOLVED" ? <Badge variant="danger">Pendiente</Badge> : c.resolvedByStaffId ? <Badge variant="success">Atendido</Badge> : <Badge>Cerrado</Badge>}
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
