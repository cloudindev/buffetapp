import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { auth } from "./auth";
import { prisma } from "./db";
import { sha256 } from "./crypto";
import { tenantDb, type TenantCtx } from "./tenant";
import { now } from "./clock";
import { parseSettings } from "@/lib/settings";
import { can, type OrgRole, type Permission, type StaffRoleT } from "@/lib/permissions";

export const ORG_COOKIE = "ba_org";
export const DEVICE_COOKIE = "ba_device";
export const STAFF_COOKIE = "ba_staff";
export const GUEST_COOKIE = "ba_guest";

const secure = (process.env.APP_URL ?? "").startsWith("https://");
export const cookieOpts = (maxAgeSec: number) =>
  ({ httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge: maxAgeSec });

export class AppError extends Error {
  constructor(
    message: string,
    public code: string = "ERROR",
    public status = 400,
    /** Values for translating the message (guest-facing errors, see i18n/guest-errors.ts). */
    public params?: Record<string, string | number>,
  ) {
    super(message);
  }
}

// ───────────────────────────── Backoffice users ─────────────────────────────

export const getUserSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

export async function requireUser() {
  const s = await getUserSession();
  if (!s) redirect("/login");
  return s.user;
}

/**
 * BuffetApp staff only (/admin). Anyone else gets a plain 404 so the area isn't advertised.
 * The flag is read from the database on every request, never from the cached session.
 */
export async function requirePlatformAdmin() {
  const s = await getUserSession();
  if (!s) redirect("/login?next=/admin");
  const u = await prisma.user.findUnique({ where: { id: s.user.id }, select: { id: true, name: true, email: true, platformAdmin: true } });
  if (!u?.platformAdmin) notFound();
  return u;
}

export async function isPlatformAdmin(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { platformAdmin: true } });
  return !!u?.platformAdmin;
}

export type OrgCtx = {
  user: { id: string; name: string; email: string };
  organization: { id: string; name: string; slug: string; plan: "STARTER" | "PRO" | "BUSINESS"; subscriptionStatus: string; trialEndsAt: Date | null; suspendedAt: Date | null };
  role: OrgRole;
  memberships: { organizationId: string; name: string; role: OrgRole }[];
  ctx: TenantCtx;
  db: ReturnType<typeof tenantDb>;
  restaurants: { id: string; name: string; slug: string }[];
};

/** Current user's organization context, or null if not logged in / no org yet. */
export const getOrgCtx = cache(async (): Promise<OrgCtx | null> => {
  const s = await getUserSession();
  if (!s) return null;
  const memberships = await prisma.membership.findMany({
    where: { userId: s.user.id },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });
  if (!memberships.length) return null;
  const wanted = (await cookies()).get(ORG_COOKIE)?.value;
  const m = memberships.find((x) => x.organizationId === wanted) ?? memberships[0];
  const all = await prisma.restaurant.findMany({
    where: { organizationId: m.organizationId },
    select: { id: true, name: true, slug: true },
    orderBy: { createdAt: "asc" },
  });
  const restaurants = m.role === "MANAGER" && m.restaurantIds.length ? all.filter((r) => m.restaurantIds.includes(r.id)) : all;
  const ctx: TenantCtx = {
    organizationId: m.organizationId,
    restaurantIds: restaurants.map((r) => r.id),
    actor: { type: "user", id: s.user.id, name: s.user.name },
  };
  return {
    user: { id: s.user.id, name: s.user.name, email: s.user.email },
    organization: {
      id: m.organization.id,
      name: m.organization.name,
      slug: m.organization.slug,
      plan: m.organization.plan,
      subscriptionStatus: m.organization.subscriptionStatus,
      trialEndsAt: m.organization.trialEndsAt,
      suspendedAt: m.organization.suspendedAt,
    },
    role: m.role,
    memberships: memberships.map((x) => ({ organizationId: x.organizationId, name: x.organization.name, role: x.role })),
    ctx,
    db: tenantDb(ctx),
    restaurants,
  };
});

export async function requireOrgCtx(permission?: Permission) {
  const o = await getOrgCtx();
  if (!o) {
    if (!(await getUserSession())) redirect("/login");
    redirect("/onboarding");
  }
  if (o.organization.suspendedAt) redirect("/suspended");
  if (permission && !can(o.role, permission)) throw new AppError("No tienes permiso para esta acción", "FORBIDDEN", 403);
  return o;
}

/** Resolves a restaurant by slug within the user's org context (404 otherwise). */
export const requireRestaurant = cache(async (slug: string) => {
  const o = await requireOrgCtx();
  const restaurant = await o.db.restaurant.findFirst({ where: { slug } });
  if (!restaurant) notFound();
  const ctx: TenantCtx = { ...o.ctx, restaurantIds: [restaurant.id] };
  return { ...o, restaurant, settings: parseSettings(restaurant.settings), rctx: ctx, rdb: tenantDb(ctx) };
});

/** For server actions: resolve by restaurant id and check permission. */
export async function restaurantAction(restaurantId: string, permission: Permission = "restaurant.manage") {
  const o = await requireOrgCtx(permission);
  if (!o.ctx.restaurantIds.includes(restaurantId)) throw new AppError("Restaurante no encontrado", "NOT_FOUND", 404);
  const restaurant = await prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId } });
  const ctx: TenantCtx = { ...o.ctx, restaurantIds: [restaurantId] };
  return { ...o, restaurant, settings: parseSettings(restaurant.settings), rctx: ctx, rdb: tenantDb(ctx) };
}

// ───────────────────────────── Paired devices ─────────────────────────────

export async function getDevice() {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!token) return null;
  return deviceFromToken(token);
}

export async function deviceFromToken(token: string) {
  const device = await prisma.device.findUnique({
    where: { tokenHash: sha256(token) },
    include: { restaurant: { include: { organization: { select: { suspendedAt: true } } } }, assignedTable: true, kdsStation: true },
  });
  if (!device || device.revokedAt) return null;
  if (device.restaurant.organization.suspendedAt) return null; // suspended from /admin
  return device;
}

/** True when this browser is a paired device of an organization suspended from /admin. */
export async function deviceSuspended() {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!token) return false;
  const d = await prisma.device.findUnique({ where: { tokenHash: sha256(token) }, select: { revokedAt: true, restaurant: { select: { organization: { select: { suspendedAt: true } } } } } });
  return !!d && !d.revokedAt && !!d.restaurant.organization.suspendedAt;
}

export type DeviceWithRestaurant = NonNullable<Awaited<ReturnType<typeof deviceFromToken>>>;

export async function requireDevice(types?: ("KIOSK" | "STAFF" | "KDS" | "CASHIER")[]) {
  const d = await getDevice();
  if (!d) throw new AppError("Dispositivo no emparejado", "DEVICE_NOT_PAIRED", 401);
  if (types && !types.includes(d.type)) throw new AppError("Tipo de dispositivo no permitido", "FORBIDDEN", 403);
  return d;
}

export function deviceTenant(d: DeviceWithRestaurant, actor?: TenantCtx["actor"]): TenantCtx {
  return {
    organizationId: d.restaurant.organizationId,
    restaurantIds: [d.restaurantId],
    actor: actor ?? { type: "device", id: d.id, name: d.name },
  };
}

// ───────────────────────────── Staff PIN sessions ─────────────────────────────

export type StaffCtx = {
  staff: { id: string; name: string; role: StaffRoleT; canDiscount: boolean; color: string | null; avatarUrl: string | null };
  staffSessionId: string;
  device: DeviceWithRestaurant | null;
  restaurant: { id: string; organizationId: string; name: string; slug: string; timezone: string; settings: ReturnType<typeof parseSettings> };
  ctx: TenantCtx;
  db: ReturnType<typeof tenantDb>;
};

/**
 * Staff context from the PIN session cookie. Requires a paired device of the same restaurant,
 * or a backoffice user of the same organization (e.g. manager using /staff from the browser).
 * Expires after the restaurant's inactivity timeout and slides on every call.
 */
export async function getStaffCtx(opts: { touch?: boolean } = { touch: true }): Promise<StaffCtx | null> {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  if (!token) return null;
  const ss = await prisma.staffSession.findUnique({ where: { tokenHash: sha256(token) } });
  if (!ss || ss.endedAt) return null;
  const staff = await prisma.staffMember.findUnique({ where: { id: ss.staffId }, include: { restaurant: { include: { organization: { select: { suspendedAt: true } } } } } });
  if (!staff || !staff.active || staff.restaurant.organization.suspendedAt) return null;
  const settings = parseSettings(staff.restaurant.settings);
  const t = await now();
  if (t.getTime() - ss.lastActiveAt.getTime() > settings.staffInactivityMinutes * 60_000) {
    await prisma.staffSession.update({ where: { id: ss.id }, data: { endedAt: t } });
    return null;
  }
  const device = await getDevice();
  if (device && device.restaurantId !== staff.restaurantId) return null;
  if (!device) {
    const o = await getOrgCtx();
    if (!o || !o.ctx.restaurantIds.includes(staff.restaurantId)) return null;
  }
  if (opts.touch !== false) {
    await prisma.staffSession.update({ where: { id: ss.id }, data: { lastActiveAt: t } });
  }
  const ctx: TenantCtx = {
    organizationId: staff.restaurant.organizationId,
    restaurantIds: [staff.restaurantId],
    actor: { type: "staff", id: staff.id, name: staff.name, role: staff.role },
  };
  return {
    staff: { id: staff.id, name: staff.name, role: staff.role, canDiscount: staff.canDiscount, color: staff.color, avatarUrl: staff.avatarUrl },
    staffSessionId: ss.id,
    device,
    restaurant: {
      id: staff.restaurant.id,
      organizationId: staff.restaurant.organizationId,
      name: staff.restaurant.name,
      slug: staff.restaurant.slug,
      timezone: staff.restaurant.timezone,
      settings,
    },
    ctx,
    db: tenantDb(ctx),
  };
}

export async function requireStaff(permission?: import("@/lib/permissions").StaffPermission) {
  const s = await getStaffCtx();
  if (!s) throw new AppError("Identifícate con tu PIN", "STAFF_LOGIN_REQUIRED", 401);
  if (permission) {
    const { staffCan } = await import("@/lib/permissions");
    if (!staffCan(s.staff.role, permission, s.staff.canDiscount)) throw new AppError("Tu rol no permite esta acción", "FORBIDDEN", 403);
  }
  return s;
}

// ───────────────────────────── Guests (session devices) ─────────────────────────────

export async function getGuest(sessionId?: string) {
  const jar = await cookies();
  const token = jar.get(GUEST_COOKIE)?.value;
  if (!token) return null;
  const sd = await prisma.sessionDevice.findUnique({
    where: { tokenHash: sha256(token) },
    include: { session: { include: { table: true, restaurant: { include: { organization: { select: { suspendedAt: true } } } } } } },
  });
  if (!sd || sd.session.restaurant.organization.suspendedAt) return null;
  if (sessionId && sd.sessionId !== sessionId) return null;
  return sd;
}
