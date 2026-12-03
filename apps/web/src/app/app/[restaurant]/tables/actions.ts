"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { newQrToken } from "@/server/seed/demo";
import { assertTableLimit, assertFeature } from "@/server/services/plan";
import { generateTagKeys, encryptTagKeys } from "@/server/nfc/keys";
import { prisma } from "@/server/db";
import { getAdminT, type AdminT } from "@/i18n/admin";

const makeCode = (t: AdminT) => z.string().trim().toUpperCase().regex(/^[A-Z]{0,3}$/, t("errors.prefix"));

const makeTableInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string(),
    prefix: makeCode(t),
    number: z.coerce.number().int().min(0).max(9999),
    seats: z.coerce.number().int().min(1).max(40),
    zoneId: z.string().nullable().optional(),
    shape: z.enum(["SQUARE", "ROUND", "RECT"]).default("SQUARE"),
  });
type TableInput = z.input<ReturnType<typeof makeTableInput>>;

export async function createTable(input: TableInput) {
  return run(async () => {
    const d = makeTableInput(await getAdminT("tables")).parse(input);
    const r = await restaurantAction(d.restaurantId);
    await assertTableLimit(r.organization.id, d.restaurantId, 1);
    const count = await r.rdb.table.count();
    const t = await r.rdb.table.create({
      data: { restaurantId: d.restaurantId, prefix: d.prefix, number: d.number, code: `${d.prefix}${d.number}`, seats: d.seats, zoneId: d.zoneId || null, shape: d.shape, qrToken: newQrToken(), posX: 40 + (count % 6) * 140, posY: 40 + Math.floor(count / 6) * 130 },
    });
    revalidatePath(`/app/${r.restaurant.slug}/tables`);
    return { id: t.id, code: t.code };
  });
}

const makeBulkInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string(),
    prefix: makeCode(t),
    from: z.coerce.number().int().min(0).max(9999),
    to: z.coerce.number().int().min(0).max(9999),
    seats: z.coerce.number().int().min(1).max(40),
    zoneId: z.string().nullable().optional(),
  });
type BulkInput = z.input<ReturnType<typeof makeBulkInput>>;

export async function bulkCreateTables(input: BulkInput) {
  return run(async () => {
    const t = await getAdminT("tables");
    const d = makeBulkInput(t).parse(input);
    if (d.to < d.from) throw new AppError(t("errors.badRange"), "BAD_RANGE");
    if (d.to - d.from + 1 > 200) throw new AppError(t("errors.tooMany"), "BAD_RANGE");
    const r = await restaurantAction(d.restaurantId);
    const existing = new Set((await r.rdb.table.findMany({ select: { code: true } })).map((t) => t.code));
    const codes = Array.from({ length: d.to - d.from + 1 }, (_, i) => d.from + i).filter((n) => !existing.has(`${d.prefix}${n}`));
    await assertTableLimit(r.organization.id, d.restaurantId, codes.length);
    const offset = existing.size;
    await r.rdb.table.createMany({
      data: codes.map((n, i) => ({
        restaurantId: d.restaurantId,
        prefix: d.prefix,
        number: n,
        code: `${d.prefix}${n}`,
        seats: d.seats,
        zoneId: d.zoneId || null,
        qrToken: newQrToken(),
        posX: 40 + ((offset + i) % 6) * 140,
        posY: 40 + Math.floor((offset + i) / 6) * 130,
      })),
    });
    revalidatePath(`/app/${r.restaurant.slug}/tables`);
    return { created: codes.length, skipped: d.to - d.from + 1 - codes.length };
  });
}

const makeUpdateInput = (t: AdminT) => makeTableInput(t).extend({ id: z.string(), active: z.boolean() });
type UpdateInput = z.input<ReturnType<typeof makeUpdateInput>>;

export async function updateTable(input: UpdateInput) {
  return run(async () => {
    const d = makeUpdateInput(await getAdminT("tables")).parse(input);
    const r = await restaurantAction(d.restaurantId);
    const t = await r.rdb.table.findFirstOrThrow({ where: { id: d.id } });
    if (d.active && !t.active) await assertTableLimit(r.organization.id, d.restaurantId, 1);
    await r.rdb.table.update({ where: { id: d.id }, data: { prefix: d.prefix, number: d.number, code: `${d.prefix}${d.number}`, seats: d.seats, zoneId: d.zoneId || null, shape: d.shape, active: d.active } });
    revalidatePath(`/app/${r.restaurant.slug}/tables`);
  });
}

export async function deleteTable(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const used = await r.rdb.tableSession.count({ where: { tableId: id } });
    if (used > 0) {
      await r.rdb.table.update({ where: { id }, data: { active: false } });
      revalidatePath(`/app/${r.restaurant.slug}/tables`);
      return { deactivated: true };
    }
    await r.rdb.table.delete({ where: { id } });
    revalidatePath(`/app/${r.restaurant.slug}/tables`);
    return { deactivated: false };
  });
}

export async function rotateQr(restaurantId: string, ids: string[]) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    const tables = await r.rdb.table.findMany({ where: { id: { in: ids } } });
    for (const t of tables) {
      await r.rdb.table.update({ where: { id: t.id }, data: { qrToken: newQrToken(), qrRotatedAt: new Date() } });
      await audit(r.rctx, { action: "table.qr_rotate", entity: "Table", entityId: t.id, restaurantId, data: { table: t.code } });
    }
    revalidatePath(`/app/${r.restaurant.slug}/tables`);
    return { rotated: tables.length };
  });
}

export async function saveZone(input: { restaurantId: string; id?: string; name: string }) {
  return run(async () => {
    const t = await getAdminT("tables");
    const d = z.object({ restaurantId: z.string(), id: z.string().optional(), name: z.string().trim().min(1, t("errors.zoneNameRequired")).max(40) }).parse(input);
    const r = await restaurantAction(d.restaurantId);
    if (d.id) await r.rdb.zone.update({ where: { id: d.id }, data: { name: d.name } });
    else await r.rdb.zone.create({ data: { restaurantId: d.restaurantId, name: d.name, sortOrder: await r.rdb.zone.count() } });
    revalidatePath(`/app/${r.restaurant.slug}/tables`);
  });
}

export async function deleteZone(restaurantId: string, id: string) {
  return run(async () => {
    const r = await restaurantAction(restaurantId);
    await r.rdb.zone.delete({ where: { id } });
    revalidatePath(`/app/${r.restaurant.slug}/tables`);
  });
}

/** Configures the table's NFC tag. SUN generates fresh AES keys (shown once) stored encrypted. */
export async function configureNfc(input: { restaurantId: string; tableId: string; mode: "NONE" | "STATIC" | "SUN"; uid?: string | null }) {
  return run(async () => {
    const t = await getAdminT("tables");
    const d = z
      .object({ restaurantId: z.string(), tableId: z.string(), mode: z.enum(["NONE", "STATIC", "SUN"]), uid: z.string().trim().toUpperCase().regex(/^([0-9A-F]{14})?$/, t("errors.uid")).nullable().optional() })
      .parse(input);
    const r = await restaurantAction(d.restaurantId);
    if (d.mode === "SUN") await assertFeature(r.organization.id, "nfcSun");
    const table = await r.rdb.table.findFirstOrThrow({ where: { id: d.tableId } });
    let keys: { metaKey: string; fileKey: string } | null = null;
    if (d.mode === "SUN") {
      keys = generateTagKeys();
      await prisma.table.update({ where: { id: table.id }, data: { nfcMode: "SUN", nfcUid: d.uid || null, nfcKeyEnc: encryptTagKeys(keys), nfcLastCounter: 0 } });
    } else {
      await prisma.table.update({ where: { id: table.id }, data: { nfcMode: d.mode, nfcUid: d.uid || null, nfcKeyEnc: null, nfcLastCounter: 0 } });
    }
    await audit(r.rctx, { action: "table.nfc_register", entity: "Table", entityId: table.id, restaurantId: d.restaurantId, data: { table: table.code, mode: d.mode, uid: d.uid || null } });
    revalidatePath(`/app/${r.restaurant.slug}/tables`);
    return { keys };
  });
}
