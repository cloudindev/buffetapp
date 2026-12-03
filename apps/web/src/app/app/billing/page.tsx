import Link from "next/link";
import { CalendarClock, CheckCircle2, CircleAlert, FlaskConical, Info, Lock, Store } from "lucide-react";
import { requireOrgCtx } from "@/server/context";
import { prisma } from "@/server/db";
import { planUsage } from "@/server/services/billing";
import { stripeConfig, stripeEnabled, trialDaysLeft } from "@/server/stripe";
import { can } from "@/lib/permissions";
import { PLAN, TRIAL_DAYS, monthlyTotal } from "@/lib/plans";
import { formatMoney } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PortalButton, SubscribeButton } from "./billing-client";

export const metadata = { title: "Facturación" };

const STATUS: Record<string, { label: string; variant: "accent" | "success" | "warning" | "danger" | "neutral" }> = {
  TRIALING: { label: "En periodo de prueba", variant: "accent" },
  ACTIVE: { label: "Activa", variant: "success" },
  PAST_DUE: { label: "Pago pendiente", variant: "warning" },
  CANCELED: { label: "Cancelada", variant: "danger" },
  INCOMPLETE: { label: "Pago incompleto", variant: "warning" },
};

const fmtDate = (d: Date) => d.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const o = await requireOrgCtx();
  if (!can(o.role, "billing.manage")) {
    return (
      <EmptyState
        icon={<Lock />}
        title="Solo el propietario gestiona la facturación"
        description={`La suscripción y los pagos de ${o.organization.name} los gestiona el propietario de la cuenta.`}
        action={<Button variant="secondary" asChild><Link href="/app">Volver al panel</Link></Button>}
      />
    );
  }
  const { status: returnStatus } = await searchParams;
  const [org, usage] = await Promise.all([prisma.organization.findUniqueOrThrow({ where: { id: o.organization.id } }), planUsage(o.organization.id)]);
  const stripeOn = stripeEnabled();
  const cfg = stripeConfig();
  const daysLeft = trialDaysLeft(org);
  const status = STATUS[org.subscriptionStatus] ?? STATUS.INCOMPLETE;
  const hasSubscription = !!org.stripeSubscriptionId && org.subscriptionStatus !== "CANCELED";
  const total = monthlyTotal(usage.restaurants);
  const price = formatMoney(PLAN.priceMonthly).replace(",00", "");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl md:text-4xl">Facturación</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">Suscripción de {org.name}. {price} al mes por restaurante, todo incluido. Precios sin IVA; cancela cuando quieras.</p>
        </div>
        {stripeOn && org.stripeCustomerId && <PortalButton />}
      </div>

      {returnStatus === "success" && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-success">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <span>¡Gracias! Hemos recibido tu suscripción. Se activa en cuanto Stripe nos confirma el pago (normalmente en unos segundos); recarga si aún no lo ves.</span>
        </div>
      )}
      {returnStatus === "cancelled" && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-border bg-surface-2 p-4 text-sm text-muted">
          <Info className="mt-0.5 size-5 shrink-0" />
          <span>Has salido del pago sin completarlo. No se ha cobrado nada.</span>
        </div>
      )}

      {!stripeOn && (
        <div className="flex items-start gap-3 rounded-xl border border-info/30 bg-info/10 p-4 text-sm">
          <FlaskConical className="mt-0.5 size-5 shrink-0 text-info" />
          <div className="flex flex-col gap-1">
            <b className="text-text">Facturación en modo demo</b>
            <span className="text-muted">
              Este servidor no tiene Stripe configurado, así que no se cobra nada y todas las funciones están disponibles. Para cobrar de verdad, configura Stripe siguiendo{" "}
              <code className="rounded bg-surface-3 px-1 py-0.5 text-xs">docs/BILLING.md</code>.
            </span>
            {cfg.secretKey && !cfg.price && <span className="text-warning">Hay clave secreta de Stripe pero falta el precio: STRIPE_PRICE.</span>}
          </div>
        </div>
      )}
      {stripeOn && !cfg.webhookSecret && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
          <CircleAlert className="mt-0.5 size-5 shrink-0" />
          <span>Falta STRIPE_WEBHOOK_SECRET: los pagos se cobrarán pero la suscripción no se actualizará automáticamente. Configura el webhook (docs/BILLING.md).</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Card data-testid="billing-plan">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardDescription>Tu plan</CardDescription>
              <Badge variant={status.variant}>{status.label}</Badge>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3">
              <CardTitle className="font-display text-4xl">{PLAN.name}</CardTitle>
              <span className="tabular text-muted">{price}/mes por restaurante + IVA</span>
            </div>
            <p className="text-sm text-muted">{PLAN.tagline}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {org.subscriptionStatus === "TRIALING" && org.trialEndsAt && (
              <div className="flex flex-col gap-2 rounded-xl bg-surface-2 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><CalendarClock className="size-4 text-accent" /> {daysLeft > 0 ? `Te quedan ${daysLeft} ${daysLeft === 1 ? "día" : "días"} de prueba` : "La prueba ha terminado"}</span>
                  <span className="text-xs text-subtle">hasta el {fmtDate(org.trialEndsAt)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, ((TRIAL_DAYS - daysLeft) / TRIAL_DAYS) * 100)}%` }} />
                </div>
                <p className="text-xs text-subtle">
                  {stripeOn ? "Si activas la suscripción ahora, los días de prueba que te quedan se mantienen y no se cobra nada hasta que terminen." : "En modo demo la prueba es informativa: no se bloquea nada al terminar."}
                </p>
              </div>
            )}
            {org.currentPeriodEnd && org.subscriptionStatus !== "TRIALING" && (
              <p className="flex items-center gap-2 text-sm text-muted">
                <CalendarClock className="size-4 text-accent" />
                {org.subscriptionStatus === "CANCELED" ? "Acceso hasta el" : "Próxima renovación:"} <span className="text-text">{fmtDate(org.currentPeriodEnd)}</span>
              </p>
            )}
            {(org.subscriptionStatus === "PAST_DUE" || org.subscriptionStatus === "INCOMPLETE") && (
              <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
                <CircleAlert className="mt-0.5 size-4 shrink-0" /> No hemos podido cobrar la última cuota. Actualiza la tarjeta en el portal de pagos para no perder el servicio.
              </p>
            )}
            <ul className="grid gap-1.5 text-sm text-muted sm:grid-cols-2">
              {PLAN.features.map((f) => (
                <li key={f} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {f}</li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tu cuota mensual</CardTitle>
            <CardDescription>Se calcula por restaurante y se ajusta sola al añadir o eliminar locales.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-col gap-2 rounded-xl bg-surface-2 p-4 text-sm">
              {usage.tablesByRestaurant.map((r) => (
                <div key={r.id} className="flex items-center gap-2">
                  <Store className="size-4 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="text-xs text-subtle">{r.tables} {r.tables === 1 ? "mesa" : "mesas"}</span>
                  <span className="tabular w-20 text-right">{price}</span>
                </div>
              ))}
              <div className="mt-1 flex items-baseline justify-between border-t border-border pt-3">
                <span className="text-muted">Total al mes ({usage.restaurants} {usage.restaurants === 1 ? "restaurante" : "restaurantes"})</span>
                <span className="font-display tabular text-2xl" data-testid="billing-total">{formatMoney(total)}</span>
              </div>
              <p className="text-right text-xs text-subtle">+ IVA (21 %)</p>
            </div>
            {stripeOn && !hasSubscription && <SubscribeButton />}
            {stripeOn && hasSubscription && <p className="text-xs text-subtle">Los cambios de restaurantes se prorratean en la siguiente factura.</p>}
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-subtle">
        {stripeOn ? "Los pagos y las facturas los gestiona Stripe; recibirás cada factura por email." : "En modo demo no se emiten facturas."} BuffetApp no guarda datos de tarjetas.
      </p>
    </div>
  );
}
