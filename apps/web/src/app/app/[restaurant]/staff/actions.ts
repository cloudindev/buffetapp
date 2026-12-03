"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { decryptPin, encryptPin, hashPin, pinLookup, isValidStaffPin } from "@/server/pin";
import { randomPin, sha256 } from "@/server/crypto";
import { now } from "@/server/clock";
import type { TenantDb } from "@/server/tenant";
import { getAdminT, type AdminT } from "@/i18n/admin";

type PinChoice = { mode: "auto"; length: 4 | 6 } | { mode: "manual"; pin: string };

const makePinChoice = (t: AdminT) =>
  z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("auto"), length: z.union([z.literal(4), z.literal(6)]).default(4) }),
    z.object({ mode: z.literal("manual"), pin: z.string().trim().refine(isValidStaffPin, t("errors.pinFormat")) }),
  ]);

const makeBaseInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string(),
    name: z.string().trim().min(1, t("errors.nameRequired")).max(40, t("errors.nameMax")),
    role: z.enum(["MANAGER", "WAITER", "KITCHEN", "CASHIER"]),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, t("errors.invalidColor")).nullable().optional(),
    canDiscount: z.boolean().default(false),
  });

/** Lookup value that never matches a real PIN: frees the PIN of a deactivated employee. */
const retiredLookup = (staffId: string) => sha256(`retired:${staffId}`);

async function pinTaken(rdb: TenantDb, lookup: string, exceptId?: string) {
  const other = await rdb.staffMember.findFirst({ where: { pinLookup: lookup, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
  return !!other;
}

/** Resolves the PIN choice into a concrete, unused PIN. */
async function resolvePin(t: AdminT, rdb: TenantDb, restaurantId: string, choice: PinChoice, exceptId?: string) {
  if (choice.mode === "manual") {
    if (await pinTaken(rdb, pinLookup(restaurantId, choice.pin), exceptId)) throw new AppError(t("errors.duplicatePin"), "DUPLICATE_PIN");
    return choice.pin;
  }
  for (let i = 0; i < 25; i++) {
    const pin = randomPin(choice.length);
    if (/^(\d)\1+$/.test(pin)) continue; // avoid 0000, 1111…
    if (!(await pinTaken(rdb, pinLookup(restaurantId, pin), exceptId))) return pin;
  }
  throw new AppError(t("errors.pinExhausted"), "PIN_EXHAUSTED");
}

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "P2002";

const makeCreateInput = (t: AdminT) => makeBaseInput(t).extend({ pin: makePinChoice(t) });

export async function createStaff(input: z.input<ReturnType<typeof makeCreateInput>>) {
  return run(async () => {
    const t = await getAdminT("staff");
    const d = makeCreateInput(t).parse(input);
    const r = await restaurantAction(d.restaurantId);
    const pin = await resolvePin(t, r.rdb, d.restaurantId, d.pin);
    let staff;
    try {
      staff = await r.rdb.staffMember.create({
        data: { restaurantId: d.restaurantId, name: d.name, role: d.role, color: d.color ?? null, canDiscount: d.canDiscount, pinHash: await hashPin(pin), pinLookup: pinLookup(d.restaurantId, pin), pinEncrypted: encryptPin(pin) },
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError(t("errors.duplicatePin"), "DUPLICATE_PIN");
      throw e;
    }
    await audit(r.rctx, { action: "staff.create", entity: "StaffMember", entityId: staff.id, restaurantId: d.restaurantId, data: { name: staff.name, role: staff.role, pin: d.pin.mode } });
    revalidatePath(`/app/${r.restaurant.slug}/staff`);
    return { id: staff.id, name: staff.name, pin: d.pin.mode === "auto" ? pin : null };
  });
}

const makeUpdateInput = (t: AdminT) => makeBaseInput(t).extend({ id: z.string() });

export async function updateStaff(input: z.input<ReturnType<typeof makeUpdateInput>>) {
  return run(async () => {
    const t = await getAdminT("staff");
    const d = makeUpdateInput(t).parse(input);
    const r = await restaurantAction(d.restaurantId);
    await r.rdb.staffMember.findFirstOrThrow({ where: { id: d.id }, select: { id: true } });
    await r.rdb.staffMember.update({ where: { id: d.id }, data: { name: d.name, role: d.role, color: d.color ?? null, canDiscount: d.canDiscount } });
    revalidatePath(`/app/${r.restaurant.slug}/staff`);
  });
}

const makeResetInput = (t: AdminT) => z.object({ restaurantId: z.string(), id: z.string(), pin: makePinChoice(t), reactivate: z.boolean().default(false) });

/** Sets a new PIN (shown once if generated). Ends the employee's open PIN sessions. Also used to reactivate. */
export async function resetStaffPin(input: z.input<ReturnType<typeof makeResetInput>>) {
  return run(async () => {
    const t = await getAdminT("staff");
    const d = makeResetInput(t).parse(input);
    const r = await restaurantAction(d.restaurantId);
    const staff = await r.rdb.staffMember.findFirstOrThrow({ where: { id: d.id } });
    const pin = await resolvePin(t, r.rdb, d.restaurantId, d.pin, staff.id);
    try {
      await r.rdb.staffMember.update({ where: { id: staff.id }, data: { pinHash: await hashPin(pin), pinLookup: pinLookup(d.restaurantId, pin), pinEncrypted: encryptPin(pin), ...(d.reactivate ? { active: true } : {}) } });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError(t("errors.duplicatePin"), "DUPLICATE_PIN");
      throw e;
    }
    await r.rdb.staffSession.updateMany({ where: { staffId: staff.id, endedAt: null }, data: { endedAt: await now() } });
    await audit(r.rctx, { action: "staff.pin_reset", entity: "StaffMember", entityId: staff.id, restaurantId: d.restaurantId, data: { name: staff.name, pin: d.pin.mode, ...(d.reactivate ? { reactivated: true } : {}) } });
    revalidatePath(`/app/${r.restaurant.slug}/staff`);
    return { name: staff.name, pin: d.pin.mode === "auto" ? pin : null };
  });
}

/** Deactivates (never deletes): history stays, open PIN sessions end and the PIN is freed for others. */
export async function deactivateStaff(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const staff = await r.rdb.staffMember.findFirstOrThrow({ where: { id } });
    if (!staff.active) return { name: staff.name };
    await r.rdb.staffMember.update({ where: { id }, data: { active: false, pinLookup: retiredLookup(id), pinEncrypted: null } });
    await r.rdb.staffSession.updateMany({ where: { staffId: id, endedAt: null }, data: { endedAt: await now() } });
    await audit(r.rctx, { action: "staff.deactivate", entity: "StaffMember", entityId: id, restaurantId, data: { name: staff.name, role: staff.role } });
    revalidatePath(`/app/${r.restaurant.slug}/staff`);
    return { name: staff.name };
  });
}

/**
 * Shows the current PIN of an active employee to a manager of the panel (eye button in Personal).
 * Every look is recorded in the audit log. PINs set before this feature, or unreadable after an
 * AUTH_SECRET rotation, can't be shown: the manager sets a new one.
 */
export async function revealStaffPin(restaurantId: string, id: string) {
  return run(async () => {
    const t = await getAdminT("staff");
    const r = await restaurantAction(z.string().parse(restaurantId));
    const staff = await r.rdb.staffMember.findFirst({ where: { id: z.string().parse(id) } });
    if (!staff) throw new AppError(t("errors.notFound"), "NOT_FOUND", 404);
    const pin = staff.active ? decryptPin(staff.pinEncrypted) : null;
    if (!pin) throw new AppError(t("errors.pinUnavailable"), "PIN_UNAVAILABLE");
    await audit(r.rctx, { action: "staff.pin_viewed", entity: "StaffMember", entityId: staff.id, restaurantId: r.restaurant.id, data: { name: staff.name } });
    return { pin };
  });
}
