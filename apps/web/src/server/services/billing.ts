import "server-only";
import { prisma } from "../db";

export type PlanUsage = {
  restaurants: number;
  /** Active tables per restaurant. */
  tablesByRestaurant: { id: string; name: string; slug: string; tables: number; nfcSun: number }[];
  maxTables: number;
  nfcSunTables: number;
  members: number;
};

/** Current consumption of the organization (restaurants drive the monthly amount). */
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
