import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { tenantDb, TenantError, type TenantCtx } from "@/server/tenant";

const actor = { type: "system" as const, id: "system" as const, name: "test" };
let A: TenantCtx;
let B: TenantCtx;
const ids: Record<string, string> = {};

beforeAll(async () => {
  const suffix = Math.random().toString(36).slice(2, 8);
  const orgA = await prisma.organization.create({ data: { name: "Org A", slug: `org-a-${suffix}` } });
  const orgB = await prisma.organization.create({ data: { name: "Org B", slug: `org-b-${suffix}` } });
  const rA = await prisma.restaurant.create({ data: { organizationId: orgA.id, name: "A", slug: `a-${suffix}` } });
  const rA2 = await prisma.restaurant.create({ data: { organizationId: orgA.id, name: "A2", slug: `a2-${suffix}` } });
  const rB = await prisma.restaurant.create({ data: { organizationId: orgB.id, name: "B", slug: `b-${suffix}` } });
  const catB = await prisma.category.create({ data: { restaurantId: rB.id, nameI18n: { es: "Secreta" } } });
  const prodB = await prisma.product.create({ data: { restaurantId: rB.id, categoryId: catB.id, nameI18n: { es: "Plato B" } } });
  const menuB = await prisma.buffetMenu.create({ data: { restaurantId: rB.id, name: "Menú B", type: "UNLIMITED_ROUNDS" } });
  await prisma.menuPriceRule.create({ data: { menuId: menuB.id, label: "x", daysOfWeek: [], startTime: "00:00", endTime: "23:59", adultPrice: 1, childPrice: 1 } });
  await prisma.category.create({ data: { restaurantId: rA.id, nameI18n: { es: "Pública" } } });
  Object.assign(ids, { orgA: orgA.id, orgB: orgB.id, rA: rA.id, rA2: rA2.id, rB: rB.id, catB: catB.id, prodB: prodB.id, menuB: menuB.id });
  A = { organizationId: orgA.id, restaurantIds: [rA.id, rA2.id], actor };
  B = { organizationId: orgB.id, restaurantIds: [rB.id], actor };
});

afterAll(async () => {
  await prisma.organization.deleteMany({ where: { id: { in: [ids.orgA, ids.orgB] } } });
  await prisma.$disconnect();
});

describe("tenant isolation", () => {
  it("lists only own restaurants and rows", async () => {
    const db = tenantDb(A);
    const rs = await db.restaurant.findMany();
    expect(rs.map((r) => r.id).sort()).toEqual([ids.rA, ids.rA2].sort());
    const cats = await db.category.findMany();
    expect(cats.every((c) => c.restaurantId === ids.rA)).toBe(true);
    expect(cats.length).toBe(1);
  });

  it("cannot read another tenant's row by id (findUnique / findFirst / count)", async () => {
    const db = tenantDb(A);
    expect(await db.product.findUnique({ where: { id: ids.prodB } })).toBeNull();
    expect(await db.product.findFirst({ where: { id: ids.prodB } })).toBeNull();
    expect(await db.category.count({ where: { restaurantId: ids.rB } })).toBe(0);
    expect(await db.restaurant.findUnique({ where: { id: ids.rB } })).toBeNull();
  });

  it("cannot read nested rows through parent of another tenant", async () => {
    const db = tenantDb(A);
    expect(await db.menuPriceRule.findMany({ where: { menuId: ids.menuB } })).toEqual([]);
    const dbB = tenantDb(B);
    expect((await dbB.menuPriceRule.findMany({ where: { menuId: ids.menuB } })).length).toBe(1);
  });

  it("cannot update or delete another tenant's rows", async () => {
    const db = tenantDb(A);
    await expect(db.product.update({ where: { id: ids.prodB }, data: { soldOut: true } })).rejects.toThrow();
    const res = await db.product.updateMany({ where: { id: ids.prodB }, data: { soldOut: true } });
    expect(res.count).toBe(0);
    const del = await db.category.deleteMany({ where: { id: ids.catB } });
    expect(del.count).toBe(0);
    expect((await prisma.product.findUnique({ where: { id: ids.prodB } }))?.soldOut).toBe(false);
  });

  it("cannot create rows in another tenant's restaurant or nested parent", async () => {
    const db = tenantDb(A);
    await expect(db.category.create({ data: { restaurantId: ids.rB, nameI18n: { es: "Hack" } } })).rejects.toBeInstanceOf(TenantError);
    await expect(
      db.menuPriceRule.create({ data: { menuId: ids.menuB, label: "hack", daysOfWeek: [], startTime: "00:00", endTime: "23:59", adultPrice: 0, childPrice: 0 } }),
    ).rejects.toBeInstanceOf(TenantError);
    await expect(db.restaurant.create({ data: { organizationId: ids.orgB, name: "x", slug: "x-" + Date.now() } })).rejects.toBeInstanceOf(TenantError);
  });

  it("cannot move a row to another tenant", async () => {
    const db = tenantDb(A);
    const c = await db.category.findFirstOrThrow();
    await expect(db.category.update({ where: { id: c.id }, data: { restaurantId: ids.rB } })).rejects.toBeInstanceOf(TenantError);
  });

  it("scopes MANAGER contexts to their restaurants", async () => {
    const db = tenantDb({ ...A, restaurantIds: [ids.rA2] });
    expect((await db.category.findMany()).length).toBe(0);
    expect((await db.restaurant.findMany()).map((r) => r.id)).toEqual([ids.rA2]);
  });

  it("fails closed for models without policy", async () => {
    const { tenantFilter } = await import("@/server/tenant");
    expect(() => tenantFilter("SomethingNew", A)).toThrow(TenantError);
  });
});
