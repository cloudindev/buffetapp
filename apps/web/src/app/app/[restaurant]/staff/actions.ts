"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { hashPin, pinLookup, isValidStaffPin } from "@/server/pin";
import { randomPin, sha256 } from "@/server/crypto";
import { now } from "@/server/clock";
import type { TenantDb } from "@/server/tenant";

const DUPLICATE_PIN = "Ese PIN ya lo usa otro empleado";

const pinChoice = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("auto"), length: z.union([z.literal(4), z.literal(6)]).default(4) }),
  z.object({ mode: z.literal("manual"), pin: z.string().trim().refine(isValidStaffPin, "El PIN debe tener de 4 a 6 cifras") }),
]);

const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Color no válido").nullable().optional();

const baseInput = z.object({
  restaurantId: z.string(),
  name: z.string().trim().min(1, "Nombre obligatorio").max(40, "Máximo 40 caracteres"),
  role: z.enum(["MANAGER", "WAITER", "KITCHEN", "CASHIER"]),
  color,
  canDiscount: z.boolean().default(false),
});

/** Lookup value that never matches a real PIN: frees the PIN of a deactivated employee. */
const retiredLookup = (staffId: string) => sha256(`retired:${staffId}`);

async function pinTaken(rdb: TenantDb, lookup: string, exceptId?: string) {
  const other = await rdb.staffMember.findFirst({ where: { pinLookup: lookup, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
  return !!other;
}

/** Resolves the PIN choice into a concrete, unused PIN. */
async function resolvePin(rdb: TenantDb, restaurantId: string, choice: z.infer<typeof pinChoice>, exceptId?: string) {
  if (choice.mode === "manual") {
    if (await pinTaken(rdb, pinLookup(restaurantId, choice.pin), exceptId)) throw new AppError(DUPLICATE_PIN, "DUPLICATE_PIN");
    return choice.pin;
  }
  for (let i = 0; i < 25; i++) {
    const pin = randomPin(choice.length);
    if (/^(\d)\1+$/.test(pin)) continue; // avoid 0000, 1111…
    if (!(await pinTaken(rdb, pinLookup(restaurantId, pin), exceptId))) return pin;
  }
  throw new AppError("No se ha podido generar un PIN libre. Prueba con 6 cifras.", "PIN_EXHAUSTED");
}

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "P2002";

const createInput = baseInput.extend({ pin: pinChoice });

export async function createStaff(input: z.input<typeof createInput>) {
  return run(async () => {
    const d = createInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    const pin = await resolvePin(r.rdb, d.restaurantId, d.pin);
    let staff;
    try {
      staff = await r.rdb.staffMember.create({
        data: { restaurantId: d.restaurantId, name: d.name, role: d.role, color: d.color ?? null, canDiscount: d.canDiscount, pinHash: await hashPin(pin), pinLookup: pinLookup(d.restaurantId, pin) },
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError(DUPLICATE_PIN, "DUPLICATE_PIN");
      throw e;
    }
    await audit(r.rctx, { action: "staff.create", entity: "StaffMember", entityId: staff.id, restaurantId: d.restaurantId, data: { name: staff.name, role: staff.role, pin: d.pin.mode } });
    revalidatePath(`/app/${r.restaurant.slug}/staff`);
    return { id: staff.id, name: staff.name, pin: d.pin.mode === "auto" ? pin : null };
  });
}

const updateInput = baseInput.extend({ id: z.string() });

export async function updateStaff(input: z.input<typeof updateInput>) {
  return run(async () => {
    const d = updateInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    await r.rdb.staffMember.findFirstOrThrow({ where: { id: d.id }, select: { id: true } });
    await r.rdb.staffMember.update({ where: { id: d.id }, data: { name: d.name, role: d.role, color: d.color ?? null, canDiscount: d.canDiscount } });
    revalidatePath(`/app/${r.restaurant.slug}/staff`);
  });
}

const resetInput = z.object({ restaurantId: z.string(), id: z.string(), pin: pinChoice, reactivate: z.boolean().default(false) });

/** Sets a new PIN (shown once if generated). Ends the employee's open PIN sessions. Also used to reactivate. */
export async function resetStaffPin(input: z.input<typeof resetInput>) {
  return run(async () => {
    const d = resetInput.parse(input);
    const r = await restaurantAction(d.restaurantId);
    const staff = await r.rdb.staffMember.findFirstOrThrow({ where: { id: d.id } });
    const pin = await resolvePin(r.rdb, d.restaurantId, d.pin, staff.id);
    try {
      await r.rdb.staffMember.update({ where: { id: staff.id }, data: { pinHash: await hashPin(pin), pinLookup: pinLookup(d.restaurantId, pin), ...(d.reactivate ? { active: true } : {}) } });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError(DUPLICATE_PIN, "DUPLICATE_PIN");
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
    await r.rdb.staffMember.update({ where: { id }, data: { active: false, pinLookup: retiredLookup(id) } });
    await r.rdb.staffSession.updateMany({ where: { staffId: id, endedAt: null }, data: { endedAt: await now() } });
    await audit(r.rctx, { action: "staff.deactivate", entity: "StaffMember", entityId: id, restaurantId, data: { name: staff.name, role: staff.role } });
    revalidatePath(`/app/${r.restaurant.slug}/staff`);
    return { name: staff.name };
  });
}
