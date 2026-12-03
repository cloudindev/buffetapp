import Link from "next/link";
import { CalendarClock, CheckCircle2, CircleAlert, FlaskConical, Info, Lock, Store } from "lucide-react";
import { requireOrgCtx } from "@/server/context";
import { prisma } from "@/server/db";
import { planUsage } from "@/server/services/billing";
import { stripeConfig, stripeEnabled, trialDaysLeft } from "@/server/stripe";
import { can } from "@/lib/permissions";
import { PLAN, TRIAL_DAYS, monthlyTotal } from "@/lib/plans";
import { formatMoney } from "@/lib/money";
import { getAdminLocale, getAdminT } from "@/i18n/admin";
import { ADMIN_INTL_LOCALE } from "@/i18n/admin-config";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PortalButton, SubscribeButton } from "./billing-client";

export async function generateMetadata() {
  const t = await getAdminT("billing");
  return { title: t("meta.title") };
}

type StatusKey = "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED" | "INCOMPLETE";
const STATUS: Record<StatusKey, "accent" | "success" | "warning" | "danger" | "neutral"> = {
  TRIALING: "accent",
  ACTIVE: "success",
  PAST_DUE: "warning",
  CANCELED: "danger",
  INCOMPLETE: "warning",
};

/** PLAN.features (src/lib/plans.ts, Spanish, shared with the landing page) → message keys under `plan.features`. */
const FEATURE_KEYS: Record<string, string> = {
  "Mesas ilimitadas": "unlimitedTables",
  "Tablets y móviles ilimitados": "unlimitedDevices",
  "Cocina (KDS), caja e impresión de comandas": "kitchen",
  "NFC seguro (NTAG 424 DNA)": "nfc",
  "Informes avanzados y por camarero": "reports",
  "Usuarios de gestión ilimitados": "users",
  "Integración con TPV (webhook)": "pos",
  "Cuatro idiomas": "languages",
};

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const [o, t, locale] = await Promise.all([requireOrgCtx(), getAdminT("billing"), getAdminLocale()]);
  const fmtDate = (d: Date) => d.toLocaleDateString(ADMIN_INTL_LOCALE[locale], { day: "numeric", month: "long", year: "numeric" });
  if (!can(o.role, "billing.manage")) {
    return (
      <EmptyState
        icon={<Lock />}
        title={t("forbidden.title")}
        description={t("forbidden.description", { org: o.organization.name })}
        action={<Button variant="secondary" asChild><Link href="/app">{t("forbidden.back")}</Link></Button>}
      />
    );
  }
  const { status: returnStatus } = await searchParams;
  const [org, usage] = await Promise.all([prisma.organization.findUniqueOrThrow({ where: { id: o.organization.id } }), planUsage(o.organization.id)]);
  const stripeOn = stripeEnabled();
  const cfg = stripeConfig();
  const daysLeft = trialDaysLeft(org);
  const statusKey: StatusKey = org.subscriptionStatus in STATUS ? (org.subscriptionStatus as StatusKey) : "INCOMPLETE";
  const hasSubscription = !!org.stripeSubscriptionId && org.subscriptionStatus !== "CANCELED";
  const total = monthlyTotal(usage.restaurants);
  const price = formatMoney(PLAN.priceMonthly).replace(",00", "");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl md:text-4xl">{t("title")}</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">{t("subtitle", { org: org.name, price })}</p>
        </div>
        {stripeOn && org.stripeCustomerId && <PortalButton />}
      </div>

      {returnStatus === "success" && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-success">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <span>{t("returnSuccess")}</span>
        </div>
      )}
      {returnStatus === "cancelled" && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-border bg-surface-2 p-4 text-sm text-muted">
          <Info className="mt-0.5 size-5 shrink-0" />
          <span>{t("returnCancelled")}</span>
        </div>
      )}

      {!stripeOn && (
        <div className="flex items-start gap-3 rounded-xl border border-info/30 bg-info/10 p-4 text-sm">
          <FlaskConical className="mt-0.5 size-5 shrink-0 text-info" />
          <div className="flex flex-col gap-1">
            <b className="text-text">{t("demo.title")}</b>
            <span className="text-muted">{t.rich("demo.body", { code: (c) => <code className="rounded bg-surface-3 px-1 py-0.5 text-xs">{c}</code> })}</span>
            {cfg.secretKey && !cfg.price && <span className="text-warning">{t("demo.missingPrice")}</span>}
          </div>
        </div>
      )}
      {stripeOn && !cfg.webhookSecret && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
          <CircleAlert className="mt-0.5 size-5 shrink-0" />
          <span>{t("missingWebhook")}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Card data-testid="billing-plan">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardDescription>{t("plan.yourPlan")}</CardDescription>
              <Badge variant={STATUS[statusKey]}>{t(`status.${statusKey}`)}</Badge>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3">
              <CardTitle className="font-display text-4xl">{PLAN.name}</CardTitle>
              <span className="tabular text-muted">{t("plan.perMonth", { price })}</span>
            </div>
            <p className="text-sm text-muted">{t("plan.tagline")}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {org.subscriptionStatus === "TRIALING" && org.trialEndsAt && (
              <div className="flex flex-col gap-2 rounded-xl bg-surface-2 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><CalendarClock className="size-4 text-accent" /> {daysLeft > 0 ? t("trial.daysLeft", { n: daysLeft }) : t("trial.ended")}</span>
                  <span className="text-xs text-subtle">{t("trial.until", { date: fmtDate(org.trialEndsAt) })}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, ((TRIAL_DAYS - daysLeft) / TRIAL_DAYS) * 100)}%` }} />
                </div>
                <p className="text-xs text-subtle">
                  {stripeOn ? t("trial.stripeNote") : t("trial.demoNote")}
                </p>
              </div>
            )}
            {org.currentPeriodEnd && org.subscriptionStatus !== "TRIALING" && (
              <p className="flex items-center gap-2 text-sm text-muted">
                <CalendarClock className="size-4 text-accent" />
                <span>{t.rich(org.subscriptionStatus === "CANCELED" ? "accessUntil" : "nextRenewal", { date: fmtDate(org.currentPeriodEnd), d: (c) => <span className="text-text">{c}</span> })}</span>
              </p>
            )}
            {(org.subscriptionStatus === "PAST_DUE" || org.subscriptionStatus === "INCOMPLETE") && (
              <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
                <CircleAlert className="mt-0.5 size-4 shrink-0" /> {t("pastDue")}
              </p>
            )}
            <ul className="grid gap-1.5 text-sm text-muted sm:grid-cols-2">
              {PLAN.features.map((f) => (
                <li key={f} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {FEATURE_KEYS[f] ? t(`plan.features.${FEATURE_KEYS[f]}`) : f}</li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("fee.title")}</CardTitle>
            <CardDescription>{t("fee.description")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-col gap-2 rounded-xl bg-surface-2 p-4 text-sm">
              {usage.tablesByRestaurant.map((r) => (
                <div key={r.id} className="flex items-center gap-2">
                  <Store className="size-4 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="text-xs text-subtle">{t("fee.tables", { n: r.tables })}</span>
                  <span className="tabular w-20 text-right">{price}</span>
                </div>
              ))}
              <div className="mt-1 flex items-baseline justify-between border-t border-border pt-3">
                <span className="text-muted">{t("fee.total", { n: usage.restaurants })}</span>
                <span className="font-display tabular text-2xl" data-testid="billing-total">{formatMoney(total)}</span>
              </div>
              <p className="text-right text-xs text-subtle">{t("fee.vat")}</p>
            </div>
            {stripeOn && !hasSubscription && <SubscribeButton />}
            {stripeOn && hasSubscription && <p className="text-xs text-subtle">{t("fee.prorated")}</p>}
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-subtle">{stripeOn ? t("footer.stripe") : t("footer.demo")}</p>
    </div>
  );
}
