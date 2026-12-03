import Link from "next/link";
import { Lock, Rocket, Store } from "lucide-react";
import { requireOrgCtx } from "@/server/context";
import { prisma } from "@/server/db";
import { planOf } from "@/server/services/plan";
import { can } from "@/lib/permissions";
import { PLANS } from "@/lib/plans";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { NewRestaurantForm } from "./new-restaurant-form";

export const metadata = { title: "Nuevo restaurante" };

export default async function NewRestaurantPage() {
  const o = await requireOrgCtx();
  const allowed = can(o.role, "restaurant.create");
  const [plan, count, timezones] = await Promise.all([
    planOf(o.organization.id),
    prisma.restaurant.count({ where: { organizationId: o.organization.id } }),
    prisma.restaurant.findMany({ where: { organizationId: o.organization.id }, select: { timezone: true }, distinct: ["timezone"] }),
  ]);
  const limit = plan.limits.restaurants;
  const atLimit = limit != null && count >= limit;
  const nextPlan = PLANS.find((p) => p.limits.restaurants == null || p.limits.restaurants > count);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">Nuevo restaurante</h1>
        <p className="mt-1.5 text-sm text-muted">
          Añade otro local a <span className="text-text">{o.organization.name}</span>. Cada restaurante tiene su carta, sus menús, sus mesas y su personal.
        </p>
      </div>

      <div className="surface-card flex items-center gap-4 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <Store className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="font-medium">Restaurantes en tu plan {plan.name}</span>
            <span className="tabular text-muted">
              {count} / {limit ?? "∞"}
            </span>
          </div>
          {limit != null && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={count} aria-label="Restaurantes usados">
              <div className={atLimit ? "h-full rounded-full bg-warning" : "h-full rounded-full bg-accent"} style={{ width: `${Math.min(100, (count / limit) * 100)}%` }} />
            </div>
          )}
        </div>
      </div>

      {!allowed ? (
        <EmptyState
          icon={<Lock />}
          title="No puedes crear restaurantes"
          description="Solo el propietario o un administrador de la organización pueden añadir restaurantes. Pídeselo a quien gestiona tu cuenta."
          action={<Button variant="secondary" asChild><Link href="/app">Volver al panel</Link></Button>}
        />
      ) : atLimit ? (
        <EmptyState
          icon={<Rocket />}
          title={`Has llegado al límite de tu plan ${plan.name}`}
          description={
            nextPlan
              ? `Tu plan incluye ${limit} ${limit === 1 ? "restaurante" : "restaurantes"}. Con ${nextPlan.name} puedes tener ${nextPlan.limits.restaurants ?? "restaurantes ilimitados"}${nextPlan.limits.restaurants ? " restaurantes" : ""}.`
              : "Tu plan no admite más restaurantes."
          }
          action={
            o.role === "OWNER" ? (
              <Button asChild><Link href="/app/billing"><Rocket /> Mejorar plan</Link></Button>
            ) : (
              <p className="text-sm text-subtle">Pide al propietario de la cuenta que mejore el plan.</p>
            )
          }
        />
      ) : (
        <NewRestaurantForm extraTimezones={timezones.map((t) => t.timezone)} />
      )}
    </div>
  );
}
