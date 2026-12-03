import "server-only";
import { prisma } from "./db";

/**
 * Multi-tenant data access. `tenantDb(ctx)` returns a Prisma client that injects tenant filters
 * into EVERY query on tenant-owned models:
 *  - org-scoped models filter by `organizationId`
 *  - restaurant-scoped models filter by `restaurantId IN ctx.restaurantIds`
 *  - child models filter through their parent relation (e.g. OrderItem → order.restaurantId)
 * Writes are validated: creating a row for a restaurant outside the context throws.
 */

export type Actor =
  | { type: "user"; id: string; name: string }
  | { type: "staff"; id: string; name: string; role: string }
  | { type: "device"; id: string; name: string }
  | { type: "guest"; id: string; name: string }
  | { type: "system"; id: "system"; name: string };

export type TenantCtx = {
  organizationId: string;
  /** Restaurants this context may access (always resolved to explicit ids, all belonging to the org). */
  restaurantIds: string[];
  actor: Actor;
};

export class TenantError extends Error {
  constructor(message = "Forbidden: cross-tenant access") {
    super(message);
    this.name = "TenantError";
  }
}

type Filter = (ctx: TenantCtx) => Record<string, unknown>;

const byRestaurant: Filter = (ctx) => ({ restaurantId: { in: ctx.restaurantIds } });

const ORG_SCOPED: Record<string, Filter> = {
  Restaurant: (ctx) => ({ organizationId: ctx.organizationId, id: { in: ctx.restaurantIds } }),
  Membership: (ctx) => ({ organizationId: ctx.organizationId }),
  AuditLog: (ctx) => ({ organizationId: ctx.organizationId }),
};

const RESTAURANT_SCOPED = [
  "Holiday",
  "Zone",
  "Table",
  "Device",
  "PairingCode",
  "StaffMember",
  "KdsStation",
  "Category",
  "Product",
  "BuffetMenu",
  "RestaurantRules",
  "TableSession",
  "Order",
  "WaiterCall",
  "PrintAgent",
  "Printer",
  "PrintRoute",
  "PrintJob",
  "DailyStat",
  "StaffSession",
] as const;

const NESTED: Record<string, { relation: string; parentModel: string; fk: string }> = {
  MenuPriceRule: { relation: "menu", parentModel: "BuffetMenu", fk: "menuId" },
  MenuProduct: { relation: "menu", parentModel: "BuffetMenu", fk: "menuId" },
  MenuCategoryRule: { relation: "menu", parentModel: "BuffetMenu", fk: "menuId" },
  MenuRules: { relation: "menu", parentModel: "BuffetMenu", fk: "menuId" },
  SessionDevice: { relation: "session", parentModel: "TableSession", fk: "sessionId" },
  CartItem: { relation: "session", parentModel: "TableSession", fk: "sessionId" },
  ExtraCharge: { relation: "session", parentModel: "TableSession", fk: "sessionId" },
  Discount: { relation: "session", parentModel: "TableSession", fk: "sessionId" },
  Payment: { relation: "session", parentModel: "TableSession", fk: "sessionId" },
  OrderItem: { relation: "order", parentModel: "Order", fk: "orderId" },
};

/** Models without tenant data (global catalogs / auth). */
const GLOBAL = new Set(["User", "Session", "Account", "Verification", "TwoFactor", "Organization", "Allergen", "DietaryTag", "StripeEvent"]);

export function tenantFilter(model: string, ctx: TenantCtx): Record<string, unknown> | null {
  if (ORG_SCOPED[model]) return ORG_SCOPED[model](ctx);
  if ((RESTAURANT_SCOPED as readonly string[]).includes(model)) return byRestaurant(ctx);
  const n = NESTED[model];
  if (n) return { [n.relation]: byRestaurant(ctx) };
  if (GLOBAL.has(model)) return null;
  // Unknown model: fail closed.
  throw new TenantError(`Model ${model} has no tenant policy`);
}

function mergeWhere(where: Record<string, unknown> | undefined, filter: Record<string, unknown>) {
  if (!where) return { ...filter };
  const and = Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : [];
  return { ...where, AND: [...and, filter] };
}

const delegateName = (model: string) => model.charAt(0).toLowerCase() + model.slice(1);

async function assertWritable(model: string, data: Record<string, unknown>, ctx: TenantCtx) {
  if ((RESTAURANT_SCOPED as readonly string[]).includes(model)) {
    const rid = data.restaurantId as string | undefined;
    if (!rid || !ctx.restaurantIds.includes(rid)) throw new TenantError();
    return;
  }
  if (model === "Restaurant") {
    if (data.organizationId !== ctx.organizationId) throw new TenantError();
    return;
  }
  if (model === "Membership" || model === "AuditLog") {
    if (data.organizationId !== ctx.organizationId) throw new TenantError();
    return;
  }
  const n = NESTED[model];
  if (n) {
    const parentId = data[n.fk] as string | undefined;
    if (!parentId) throw new TenantError(`Missing ${n.fk}`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const parent = await (prisma as any)[delegateName(n.parentModel)].findFirst({
      where: { id: parentId, restaurantId: { in: ctx.restaurantIds } },
      select: { id: true },
    });
    if (!parent) throw new TenantError();
  }
}

const READ_OPS = new Set(["findMany", "findFirst", "findFirstOrThrow", "findUnique", "findUniqueOrThrow", "count", "aggregate", "groupBy", "updateMany", "deleteMany", "update", "delete", "updateManyAndReturn"]);

export function tenantDb(ctx: TenantCtx) {
  if (!ctx.organizationId || !Array.isArray(ctx.restaurantIds)) throw new TenantError("Invalid tenant context");
  return prisma.$extends({
    name: "tenant",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const filter = tenantFilter(model, ctx);
          if (!filter) return query(args);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const a = (args ?? {}) as any;
          if (READ_OPS.has(operation)) {
            a.where = mergeWhere(a.where, filter);
          } else if (operation === "create") {
            await assertWritable(model, a.data, ctx);
          } else if (operation === "createMany" || operation === "createManyAndReturn") {
            const rows = Array.isArray(a.data) ? a.data : [a.data];
            for (const row of rows) await assertWritable(model, row, ctx);
          } else if (operation === "upsert") {
            a.where = mergeWhere(a.where, filter);
            await assertWritable(model, a.create, ctx);
          }
          // Writes that change the tenant key are refused.
          if ((operation === "update" || operation === "updateMany" || operation === "upsert") && a.data) {
            const d = operation === "upsert" ? a.update : a.data;
            if (d && ("restaurantId" in d || "organizationId" in d)) {
              const target = d.restaurantId ?? d.organizationId;
              if (typeof target === "string" && !ctx.restaurantIds.includes(target) && target !== ctx.organizationId) {
                throw new TenantError();
              }
            }
          }
          return query(a);
        },
      },
    },
  });
}

export type TenantDb = ReturnType<typeof tenantDb>;

/** Builds a context for a whole organization (all its restaurants). */
export async function orgContext(organizationId: string, actor: Actor, restrictTo?: string[]): Promise<TenantCtx> {
  const restaurants = await prisma.restaurant.findMany({ where: { organizationId }, select: { id: true } });
  let ids = restaurants.map((r) => r.id);
  if (restrictTo && restrictTo.length) ids = ids.filter((id) => restrictTo.includes(id));
  return { organizationId, restaurantIds: ids, actor };
}

/** Builds a context for a single restaurant (device / guest / staff flows). */
export async function restaurantContext(restaurantId: string, actor: Actor): Promise<TenantCtx> {
  const r = await prisma.restaurant.findUnique({ where: { id: restaurantId }, select: { organizationId: true } });
  if (!r) throw new TenantError("Restaurant not found");
  return { organizationId: r.organizationId, restaurantIds: [restaurantId], actor };
}
