import Link from "next/link";
import { Lock, Store } from "lucide-react";
import { requireOrgCtx } from "@/server/context";
import { prisma } from "@/server/db";
import { can } from "@/lib/permissions";
import { PLAN, monthlyTotal } from "@/lib/plans";
import { formatMoney } from "@/lib/money";
import { getAdminT } from "@/i18n/admin";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { NewRestaurantForm } from "./new-restaurant-form";

export async function generateMetadata() {
  const t = await getAdminT("newRestaurant");
  return { title: t("meta.title") };
}

export default async function NewRestaurantPage() {
  const [o, t] = await Promise.all([requireOrgCtx(), getAdminT("newRestaurant")]);
  const allowed = can(o.role, "restaurant.create");
  const [count, timezones] = await Promise.all([
    prisma.restaurant.count({ where: { organizationId: o.organization.id } }),
    prisma.restaurant.findMany({ where: { organizationId: o.organization.id }, select: { timezone: true }, distinct: ["timezone"] }),
  ]);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("title")}</h1>
        <p className="mt-1.5 text-sm text-muted">{t.rich("intro", { org: o.organization.name, name: (c) => <span className="text-text">{c}</span> })}</p>
      </div>

      <div className="surface-card flex items-center gap-4 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <Store className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{t("pricing.title", { price: formatMoney(PLAN.priceMonthly).replace(",00", "") })}</p>
          <p className="mt-0.5 text-xs text-muted">{t("pricing.detail", { n: count, total: formatMoney(monthlyTotal(count + 1)) })}</p>
        </div>
      </div>

      {!allowed ? (
        <EmptyState
          icon={<Lock />}
          title={t("forbidden.title")}
          description={t("forbidden.description")}
          action={<Button variant="secondary" asChild><Link href="/app">{t("forbidden.back")}</Link></Button>}
        />
      ) : (
        <NewRestaurantForm extraTimezones={timezones.map((t) => t.timezone)} />
      )}
    </div>
  );
}
