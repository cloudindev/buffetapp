import "server-only";
import { prisma } from "../db";
import { planById, type PlanId } from "@/lib/plans";

export type PlanUsage = {
  restaurants: number;
  /** Active tables per restaurant (plan table limits are per restaurant). */
  tablesByRestaurant: { id: string; name: string; slug: string; tables: number; nfcSun: number }[];
  maxTables: number;
  nfcSunTables: number;
  members: number;
};

/** Current consumption of the organization against plan limits. */
export async function planUsage(organizationId: string): Promise<PlanUsage> {
  const [restaurants, members] = await Promise.all([
    prisma.restaurant.findMany({
      where: { organizationId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, slug: true, _count: { select: { tables: { where: { active: true } } } } },
    }),
    prisma.membership.count({ where: { organizationId } }),
  ]);
  const nfc = await prisma.table.groupBy({
    by: ["restaurantId"],
    where: { restaurantId: { in: restaurants.map((r) => r.id) }, active: true, nfcMode: "SUN" },
    _count: { _all: true },
  });
  const nfcBy = new Map(nfc.map((n) => [n.restaurantId, n._count._all]));
  const tablesByRestaurant = restaurants.map((r) => ({ id: r.id, name: r.name, slug: r.slug, tables: r._count.tables, nfcSun: nfcBy.get(r.id) ?? 0 }));
  return {
    restaurants: restaurants.length,
    tablesByRestaurant,
    maxTables: Math.max(0, ...tablesByRestaurant.map((r) => r.tables)),
    nfcSunTables: tablesByRestaurant.reduce((a, r) => a + r.nfcSun, 0),
    members,
  };
}

/** Reasons why the organization does not fit in a plan (empty = it fits). */
export function planBlockers(usage: PlanUsage, planId: PlanId): string[] {
  const plan = planById(planId);
  const out: string[] = [];
  const l = plan.limits;
  if (l.restaurants != null && usage.restaurants > l.restaurants) {
    out.push(`Tienes ${usage.restaurants} restaurantes y ${plan.name} permite ${l.restaurants}.`);
  }
  if (l.tables != null) {
    for (const r of usage.tablesByRestaurant.filter((x) => x.tables > l.tables!)) {
      out.push(`${r.name} tiene ${r.tables} mesas activas y ${plan.name} permite ${l.tables}.`);
    }
  }
  if (!l.nfcSun && usage.nfcSunTables > 0) {
    out.push(`${usage.nfcSunTables} ${usage.nfcSunTables === 1 ? "mesa usa" : "mesas usan"} NFC seguro (NTAG 424 DNA), que ${plan.name} no incluye.`);
  }
  if (!l.multiUser && usage.members > 1) {
    out.push(`Tu organización tiene ${usage.members} usuarios de gestión y ${plan.name} solo admite uno.`);
  }
  return out;
}
