import Link from "next/link";
import { CalendarClock, CheckCircle2, CircleAlert, FlaskConical, Info, Lock, Nfc, Rocket, Store, Grid3x3, Users } from "lucide-react";
import { requireOrgCtx } from "@/server/context";
import { prisma } from "@/server/db";
import { planBlockers, planUsage } from "@/server/services/billing";
import { stripeConfig, stripeEnabled, trialDaysLeft } from "@/server/stripe";
import { can } from "@/lib/permissions";
import { PLANS, TRIAL_DAYS, planById, type PlanId } from "@/lib/plans";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PlanCards, PortalButton } from "./billing-client";

export const metadata = { title: "Facturación" };

const STATUS: Record<string, { label: string; variant: "accent" | "success" | "warning" | "danger" | "neutral" }> = {
  TRIALING: { label: "En periodo de prueba", variant: "accent" },
  ACTIVE: { label: "Activa", variant: "success" },
  PAST_DUE: { label: "Pago pendiente", variant: "warning" },
  CANCELED: { label: "Cancelada", variant: "danger" },
  INCOMPLETE: { label: "Pago incompleto", variant: "warning" },
};

const fmtDate = (d: Date) => d.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });

function Meter({ icon, label, used, limit, hint }: { icon: React.ReactNode; label: string; used: number; limit: number | null; hint?: string }) {
  const ratio = limit ? used / limit : 0;
  const tone = limit == null ? "bg-success" : ratio > 1 ? "bg-danger" : ratio >= 0.8 ? "bg-warning" : "bg-accent";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-accent [&_svg]:size-4">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="tabular font-medium">
          {used} <span className="text-subtle">/ {limit ?? "∞"}</span>
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-3" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit ?? used} aria-valuenow={used}>
        <div className={cn("h-full rounded-full transition-all", tone)} style={{ width: limit == null ? "100%" : `${Math.min(100, ratio * 100)}%`, opacity: limit == null ? 0.35 : 1 }} />
      </div>
      {hint && <p className="text-xs text-subtle">{hint}</p>}
    </div>
  );
}

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const o = await requireOrgCtx();
  if (!can(o.role, "billing.manage")) {
    return (
      <EmptyState
        icon={<Lock />}
        title="Solo el propietario gestiona la facturación"
        description={`El plan y los pagos de ${o.organization.name} los gestiona el propietario de la cuenta. Si necesitas más mesas o restaurantes, pídele que mejore el plan.`}
        action={<Button variant="secondary" asChild><Link href="/app">Volver al panel</Link></Button>}
      />
    );
  }
  const { status: returnStatus } = await searchParams;
  const [org, usage] = await Promise.all([prisma.organization.findUniqueOrThrow({ where: { id: o.organization.id } }), planUsage(o.organization.id)]);
  const plan = planById(org.plan);
  const stripeOn = stripeEnabled();
  const cfg = stripeConfig();
  const daysLeft = trialDaysLeft(org);
  const status = STATUS[org.subscriptionStatus] ?? STATUS.INCOMPLETE;
  const blockers = Object.fromEntries(PLANS.map((p) => [p.id, planBlockers(usage, p.id)])) as Record<PlanId, string[]>;
  const tableLimit = plan.limits.tables;
  const busiest = [...usage.tablesByRestaurant].sort((a, b) => b.tables - a.tables)[0];
  const nearLimit =
    (plan.limits.restaurants != null && usage.restaurants >= plan.limits.restaurants) || (tableLimit != null && usage.maxTables >= tableLimit * 0.8);
  const upgrade = PLANS.find((p) => p.priceMonthly > plan.priceMonthly);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl md:text-4xl">Facturación</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">Plan y suscripción de {org.name}. Precios mensuales sin IVA; cancela cuando quieras.</p>
        </div>
        {stripeOn && org.stripeCustomerId && <PortalButton />}
      </div>

      {returnStatus === "success" && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-success">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <span>¡Gracias! Hemos recibido tu suscripción. El plan se actualiza en cuanto Stripe nos confirma el pago (normalmente en unos segundos); recarga si aún no lo ves.</span>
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
              Este servidor no tiene claves de Stripe configuradas, así que no se cobra nada: puedes cambiar de plan directamente con los botones de abajo. Los límites de cada plan se aplican igual
              (restaurantes, mesas, NFC seguro y usuarios). Para cobrar de verdad, configura Stripe siguiendo <code className="rounded bg-surface-3 px-1 py-0.5 text-xs">docs/BILLING.md</code>.
            </span>
            {cfg.secretKey && (
              <span className="text-warning">
                Hay clave secreta de Stripe pero faltan precios: {PLANS.filter((p) => !cfg.prices[p.id]).map((p) => `STRIPE_PRICE_${p.id}`).join(", ")}.
              </span>
            )}
          </div>
        </div>
      )}
      {stripeOn && !cfg.webhookSecret && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
          <CircleAlert className="mt-0.5 size-5 shrink-0" />
          <span>Falta STRIPE_WEBHOOK_SECRET: los pagos se cobrarán pero el plan no se actualizará automáticamente. Configura el webhook (docs/BILLING.md).</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardDescription>Plan actual</CardDescription>
              <Badge variant={status.variant}>{status.label}</Badge>
            </div>
            <div className="flex items-baseline gap-3">
              <CardTitle className="font-display text-4xl font-normal">{plan.name}</CardTitle>
              <span className="tabular text-muted">{formatMoney(plan.priceMonthly)}/mes + IVA</span>
            </div>
            <p className="text-sm text-muted">{plan.tagline}</p>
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
                  {stripeOn ? "Si eliges un plan ahora, los días de prueba que te quedan se mantienen y no se cobra nada hasta que terminen." : "En modo demo la prueba es informativa: no se bloquea nada al terminar."}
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
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {f}</li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Uso del plan</CardTitle>
            <CardDescription>Lo que tienes ahora frente a lo que incluye {plan.name}.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <Meter icon={<Store />} label="Restaurantes" used={usage.restaurants} limit={plan.limits.restaurants} />
            {usage.tablesByRestaurant.map((r) => (
              <Meter key={r.id} icon={<Grid3x3 />} label={`Mesas activas · ${r.name}`} used={r.tables} limit={tableLimit} hint={r.id === busiest?.id && usage.tablesByRestaurant.length > 1 && tableLimit ? "El límite de mesas es por restaurante." : undefined} />
            ))}
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant={plan.limits.nfcSun ? "success" : usage.nfcSunTables ? "danger" : "neutral"}><Nfc className="size-3" /> NFC seguro {plan.limits.nfcSun ? "incluido" : "no incluido"}{usage.nfcSunTables ? ` · ${usage.nfcSunTables} en uso` : ""}</Badge>
              <Badge variant={plan.limits.multiUser || usage.members <= 1 ? "neutral" : "danger"}><Users className="size-3" /> {usage.members} {usage.members === 1 ? "usuario" : "usuarios"} de gestión{plan.limits.multiUser ? "" : " (máx. 1)"}</Badge>
            </div>
            {nearLimit && upgrade && (
              <div className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-accent-soft p-4 sm:flex-row sm:items-center">
                <Rocket className="size-5 shrink-0 text-accent" />
                <p className="flex-1 text-sm">
                  <b>Estás al límite de {plan.name}.</b> <span className="text-muted">Con {upgrade.name}: {upgrade.features.slice(0, 2).join(" · ").toLowerCase()}.</span>
                </p>
                <Button size="sm" asChild><a href="#planes">Mejorar a {upgrade.name}</a></Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <section id="planes" aria-labelledby="planes-title" className="flex scroll-mt-24 flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="planes-title" className="font-display text-2xl">Planes</h2>
            <p className="text-sm text-muted">Todos incluyen {TRIAL_DAYS} días de prueba, tablets y móviles ilimitados, KDS, caja e impresión.</p>
          </div>
        </div>
        <PlanCards current={org.plan} mode={stripeOn ? "stripe" : "demo"} blockers={blockers} hasSubscription={!!org.stripeSubscriptionId && org.subscriptionStatus !== "CANCELED"} />
        <p className="text-xs text-subtle">
          Precios sin IVA (21 %). {stripeOn ? "Los pagos y las facturas los gestiona Stripe; recibirás cada factura por email." : "En modo demo no se emiten facturas."} BuffetApp no guarda datos de tarjetas.
        </p>
      </section>
    </div>
  );
}
