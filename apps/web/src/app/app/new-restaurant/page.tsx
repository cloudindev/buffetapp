import Link from "next/link";
import { Lock, Store } from "lucide-react";
import { requireOrgCtx } from "@/server/context";
import { prisma } from "@/server/db";
import { can } from "@/lib/permissions";
import { PLAN, monthlyTotal } from "@/lib/plans";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { NewRestaurantForm } from "./new-restaurant-form";

export const metadata = { title: "Nuevo restaurante" };

export default async function NewRestaurantPage() {
  const o = await requireOrgCtx();
  const allowed = can(o.role, "restaurant.create");
  const [count, timezones] = await Promise.all([
    prisma.restaurant.count({ where: { organizationId: o.organization.id } }),
    prisma.restaurant.findMany({ where: { organizationId: o.organization.id }, select: { timezone: true }, distinct: ["timezone"] }),
  ]);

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
          <p className="text-sm font-medium">Cada restaurante suma {formatMoney(PLAN.priceMonthly).replace(",00", "")} al mes + IVA, todo incluido</p>
          <p className="mt-0.5 text-xs text-muted">
            Ahora tienes {count} {count === 1 ? "restaurante" : "restaurantes"}; con este pasarás a {formatMoney(monthlyTotal(count + 1))} al mes. Durante la prueba no se cobra nada.
          </p>
        </div>
      </div>

      {!allowed ? (
        <EmptyState
          icon={<Lock />}
          title="No puedes crear restaurantes"
          description="Solo el propietario o un administrador de la organización pueden añadir restaurantes. Pídeselo a quien gestiona tu cuenta."
          action={<Button variant="secondary" asChild><Link href="/app">Volver al panel</Link></Button>}
        />
      ) : (
        <NewRestaurantForm extraTimezones={timezones.map((t) => t.timezone)} />
      )}
    </div>
  );
}
