import "server-only";
import { prisma } from "../db";
import { audit } from "../audit";
import { AppError } from "../context";
import { monthlyTotal } from "@/lib/plans";

/**
 * Platform admin (/admin): read models and support actions across all organizations.
 * Uses the raw client on purpose (no tenant scoping): callers must have passed requirePlatformAdmin().
 */

const DAY = 86_400_000;
export const ORG_STATUSES = ["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED", "INCOMPLETE"] as const;
export type OrgFilter = (typeof ORG_STATUSES)[number] | "all" | "suspended" | "trialExpired";

export async function platformOverview(now = new Date()) {
  const since = new Date(now.getTime() - 30 * DAY);
  const in7 = new Date(now.getTime() + 7 * DAY);
  const [byStatus, suspended, restaurants, newOrgs, endingSoon, expired, activeOrgs, sessions, orders] = await Promise.all([
    prisma.organization.groupBy({ by: ["subscriptionStatus"], _count: { _all: true } }),
    prisma.organization.count({ where: { suspendedAt: { not: null } } }),
    prisma.restaurant.count(),
    prisma.organization.count({ where: { createdAt: { gte: since } } }),
    prisma.organization.count({ where: { subscriptionStatus: "TRIALING", trialEndsAt: { gte: now, lte: in7 } } }),
    prisma.organization.count({ where: { subscriptionStatus: "TRIALING", trialEndsAt: { lt: now } } }),
    prisma.organization.findMany({ where: { subscriptionStatus: "ACTIVE", suspendedAt: null }, select: { _count: { select: { restaurants: true } } } }),
    prisma.tableSession.aggregate({ where: { openedAt: { gte: since } }, _count: { _all: true }, _sum: { adults: true, children: true, infants: true } }),
    prisma.order.count({ where: { sentAt: { gte: since } } }),
  ]);
  const status = Object.fromEntries(ORG_STATUSES.map((s) => [s, 0])) as Record<(typeof ORG_STATUSES)[number], number>;
  for (const r of byStatus) status[r.subscriptionStatus as keyof typeof status] = r._count._all;
  return {
    organizations: byStatus.reduce((n, r) => n + r._count._all, 0),
    status,
    suspended,
    restaurants,
    newOrgs30d: newOrgs,
    trialsEndingSoon: endingSoon,
    trialsExpired: expired,
    /** Estimated monthly revenue (cents, VAT excluded) of paying, non-suspended organizations. */
    mrr: activeOrgs.reduce((n, o) => n + monthlyTotal(o._count.restaurants), 0),
    sessions30d: sessions._count._all,
    diners30d: (sessions._sum.adults ?? 0) + (sessions._sum.children ?? 0) + (sessions._sum.infants ?? 0),
    orders30d: orders,
  };
}

/** Per-restaurant activity: sessions/orders in the last 30 days and the last table opened ever. */
async function activityByRestaurant(restaurantIds: string[], now: Date) {
  const since = new Date(now.getTime() - 30 * DAY);
  const [last, sessions, orders] = await Promise.all([
    prisma.tableSession.groupBy({ by: ["restaurantId"], where: { restaurantId: { in: restaurantIds } }, _max: { openedAt: true } }),
    prisma.tableSession.groupBy({ by: ["restaurantId"], where: { restaurantId: { in: restaurantIds }, openedAt: { gte: since } }, _count: { _all: true } }),
    prisma.order.groupBy({ by: ["restaurantId"], where: { restaurantId: { in: restaurantIds }, sentAt: { gte: since } }, _count: { _all: true } }),
  ]);
  const m = new Map<string, { lastSessionAt: Date | null; sessions30d: number; orders30d: number }>();
  for (const id of restaurantIds) m.set(id, { lastSessionAt: null, sessions30d: 0, orders30d: 0 });
  for (const r of last) m.get(r.restaurantId)!.lastSessionAt = r._max.openedAt;
  for (const r of sessions) m.get(r.restaurantId)!.sessions30d = r._count._all;
  for (const r of orders) m.get(r.restaurantId)!.orders30d = r._count._all;
  return m;
}

export async function listOrganizations(opts: { q?: string; filter?: OrgFilter } = {}, now = new Date()) {
  const q = opts.q?.trim();
  const filter = opts.filter ?? "all";
  const orgs = await prisma.organization.findMany({
    where: {
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { slug: { contains: q, mode: "insensitive" } },
              { restaurants: { some: { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] } } },
              { memberships: { some: { user: { email: { contains: q, mode: "insensitive" } } } } },
            ],
          }
        : {}),
      ...(filter === "suspended"
        ? { suspendedAt: { not: null } }
        : filter === "trialExpired"
          ? { subscriptionStatus: "TRIALING", trialEndsAt: { lt: now } }
          : filter !== "all"
            ? { subscriptionStatus: filter }
            : {}),
    },
    include: {
      restaurants: { select: { id: true, name: true, slug: true }, orderBy: { createdAt: "asc" } },
      memberships: { where: { role: "OWNER" }, take: 1, orderBy: { createdAt: "asc" }, include: { user: { select: { name: true, email: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const act = await activityByRestaurant(orgs.flatMap((o) => o.restaurants.map((r) => r.id)), now);
  return orgs.map((o) => {
    const rs = o.restaurants.map((r) => act.get(r.id)!);
    const last = rs.reduce<Date | null>((d, r) => (r.lastSessionAt && (!d || r.lastSessionAt > d) ? r.lastSessionAt : d), null);
    return {
      id: o.id,
      name: o.name,
      slug: o.slug,
      createdAt: o.createdAt,
      subscriptionStatus: o.subscriptionStatus,
      trialEndsAt: o.trialEndsAt,
      currentPeriodEnd: o.currentPeriodEnd,
      suspendedAt: o.suspendedAt,
      owner: o.memberships[0]?.user ?? null,
      restaurants: o.restaurants,
      lastSessionAt: last,
      sessions30d: rs.reduce((n, r) => n + r.sessions30d, 0),
      orders30d: rs.reduce((n, r) => n + r.orders30d, 0),
    };
  });
}

export async function organizationDetail(id: string, now = new Date()) {
  const org = await prisma.organization.findUnique({
    where: { id },
    include: {
      memberships: { include: { user: { select: { id: true, name: true, email: true, createdAt: true, twoFactorEnabled: true } } }, orderBy: { createdAt: "asc" } },
      restaurants: {
        orderBy: { createdAt: "asc" },
        include: {
          _count: {
            select: {
              tables: { where: { active: true } },
              products: { where: { active: true } },
              staff: { where: { active: true } },
              devices: { where: { revokedAt: null } },
            },
          },
          devices: { where: { revokedAt: null }, select: { lastSeenAt: true }, orderBy: { lastSeenAt: { sort: "desc", nulls: "last" } }, take: 1 },
        },
      },
      auditLogs: { where: { action: { startsWith: "platform." } }, orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  if (!org) return null;
  const userIds = org.memberships.map((m) => m.userId);
  const [act, lastLogins] = await Promise.all([
    activityByRestaurant(org.restaurants.map((r) => r.id), now),
    prisma.session.groupBy({ by: ["userId"], where: { userId: { in: userIds } }, _max: { updatedAt: true } }),
  ]);
  const lastLogin = new Map(lastLogins.map((l) => [l.userId, l._max.updatedAt]));
  return {
    ...org,
    members: org.memberships.map((m) => ({ role: m.role, ...m.user, lastSeenAt: lastLogin.get(m.userId) ?? null })),
    restaurants: org.restaurants.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      active: r.active,
      createdAt: r.createdAt,
      logoUrl: r.logoUrl,
      counts: r._count,
      deviceLastSeenAt: r.devices[0]?.lastSeenAt ?? null,
      ...act.get(r.id)!,
    })),
  };
}

type Admin = { id: string; name: string };
const actor = (a: Admin) => ({ type: "user" as const, id: a.id, name: `${a.name} (BuffetApp)` });

/** Extends (or restarts) the free trial by `days`. Trials of organizations billed in Stripe are Stripe's. */
export async function extendTrial(admin: Admin, organizationId: string, days: number, now = new Date()) {
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new AppError("Días no válidos (1–90)", "VALIDATION");
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org) throw new AppError("Organización no encontrada", "NOT_FOUND", 404);
  if (org.stripeSubscriptionId && org.subscriptionStatus !== "CANCELED")
    throw new AppError("Esta organización tiene una suscripción en Stripe: su periodo de prueba se gestiona allí", "STRIPE_MANAGED");
  const from = org.subscriptionStatus === "TRIALING" && org.trialEndsAt && org.trialEndsAt > now ? org.trialEndsAt : now;
  const until = new Date(from.getTime() + days * DAY);
  await prisma.$transaction(async (tx) => {
    await tx.organization.update({ where: { id: org.id }, data: { subscriptionStatus: "TRIALING", trialEndsAt: until } });
    await audit({ organizationId: org.id, actor: actor(admin) }, { action: "platform.trial_extended", entity: "organization", entityId: org.id, data: { days, until: until.toISOString(), previousStatus: org.subscriptionStatus } }, tx);
  });
  return { trialEndsAt: until };
}

export async function suspendOrganization(admin: Admin, organizationId: string, reason: string) {
  const r = reason.trim();
  if (r.length < 3 || r.length > 300) throw new AppError("Indica el motivo (3–300 caracteres)", "VALIDATION");
  await prisma.$transaction(async (tx) => {
    const org = await tx.organization.findUnique({ where: { id: organizationId }, select: { suspendedAt: true } });
    if (!org) throw new AppError("Organización no encontrada", "NOT_FOUND", 404);
    if (org.suspendedAt) throw new AppError("La cuenta ya está suspendida", "ALREADY");
    await tx.organization.update({ where: { id: organizationId }, data: { suspendedAt: new Date(), suspendedReason: r } });
    await audit({ organizationId, actor: actor(admin) }, { action: "platform.suspended", entity: "organization", entityId: organizationId, data: { reason: r } }, tx);
  });
}

export async function reactivateOrganization(admin: Admin, organizationId: string) {
  await prisma.$transaction(async (tx) => {
    const org = await tx.organization.findUnique({ where: { id: organizationId }, select: { suspendedAt: true } });
    if (!org) throw new AppError("Organización no encontrada", "NOT_FOUND", 404);
    if (!org.suspendedAt) throw new AppError("La cuenta no está suspendida", "ALREADY");
    await tx.organization.update({ where: { id: organizationId }, data: { suspendedAt: null, suspendedReason: null } });
    await audit({ organizationId, actor: actor(admin) }, { action: "platform.reactivated", entity: "organization", entityId: organizationId }, tx);
  });
}
