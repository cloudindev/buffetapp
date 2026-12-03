"use server";
import { z } from "zod";
import { isIP } from "node:net";
import { createHmac } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { restaurantAction, AppError } from "@/server/context";
import { run } from "@/server/action";
import { audit } from "@/server/audit";
import { prisma } from "@/server/db";
import { clientIp } from "@/server/request";
import { processImage, deleteObject } from "@/server/storage";
import { invalidateCatalog } from "@/server/services/catalog";
import { syncRestaurantQuantity } from "@/server/stripe";
import { restaurantSettingsSchema } from "@/lib/settings";
import { LOCALES } from "@/i18n/config";
import type { PosBillPayload } from "@/server/services/pos";
import { computeBill } from "@/domain/bill";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, "Hora no válida (HH:mm)");

function revalidateAll(slug: string) {
  revalidatePath(`/app/${slug}`, "layout");
}

// ───────────────────────────── Marca ─────────────────────────────

const brandInput = z.object({
  restaurantId: z.string(),
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(80, "Máximo 80 caracteres"),
  address: z.string().trim().max(160, "Máximo 160 caracteres").transform((v) => v || null),
  brandColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color no válido")
    .nullable(),
});

export async function saveBrand(input: z.input<typeof brandInput>) {
  return run(async () => {
    const { restaurantId, ...d } = brandInput.parse(input);
    const r = await restaurantAction(restaurantId);
    await r.rdb.restaurant.update({ where: { id: restaurantId }, data: d });
    invalidateCatalog(restaurantId);
    revalidateAll(r.restaurant.slug);
  });
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** processImage stores thumb/card/full variants; we keep one URL, so remove the whole set. */
async function deleteImageSet(url: string) {
  const m = /^(.*)-(thumb|card|full)\.webp$/.exec(url);
  if (!m) return deleteObject(url);
  await Promise.all(["thumb", "card", "full"].map((v) => deleteObject(`${m[1]}-${v}.webp`)));
}

export async function uploadBrandImage(form: FormData) {
  return run(async () => {
    const restaurantId = z.string().parse(form.get("restaurantId"));
    const kind = z.enum(["logo", "cover"]).parse(form.get("kind"));
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new AppError("Selecciona una imagen", "VALIDATION");
    if (!file.type.startsWith("image/")) throw new AppError("El archivo debe ser una imagen (JPG, PNG o WebP)", "VALIDATION");
    if (file.size > MAX_IMAGE_BYTES) throw new AppError("La imagen supera los 8 MB", "VALIDATION");
    const r = await restaurantAction(restaurantId);
    let processed;
    try {
      processed = await processImage(Buffer.from(await file.arrayBuffer()), { prefix: `r/${restaurantId}/brand`, aspect: kind === "logo" ? 1 : 3 });
    } catch {
      throw new AppError("No se pudo procesar la imagen. Prueba con otro archivo.", "BAD_IMAGE");
    }
    const url = kind === "logo" ? processed.images.card : processed.images.full;
    const previous = kind === "logo" ? r.restaurant.logoUrl : r.restaurant.coverUrl;
    await r.rdb.restaurant.update({ where: { id: restaurantId }, data: kind === "logo" ? { logoUrl: url } : { coverUrl: url } });
    if (previous) await deleteImageSet(previous);
    invalidateCatalog(restaurantId);
    revalidateAll(r.restaurant.slug);
    return { url };
  });
}

export async function removeBrandImage(restaurantId: string, kind: "logo" | "cover") {
  return run(async () => {
    const k = z.enum(["logo", "cover"]).parse(kind);
    const r = await restaurantAction(restaurantId);
    const previous = k === "logo" ? r.restaurant.logoUrl : r.restaurant.coverUrl;
    await r.rdb.restaurant.update({ where: { id: restaurantId }, data: k === "logo" ? { logoUrl: null } : { coverUrl: null } });
    if (previous) await deleteImageSet(previous);
    invalidateCatalog(restaurantId);
    revalidateAll(r.restaurant.slug);
  });
}

// ───────────────────────────── Horarios ─────────────────────────────

const range = z.tuple([hhmm, hhmm]).refine(([a, b]) => a !== b, "La hora de inicio y fin no pueden coincidir");
const hoursInput = z.object({
  restaurantId: z.string(),
  hours: z.object(Object.fromEntries(DAYS.map((d) => [d, z.array(range).max(4, "Máximo 4 franjas por día")])) as Record<(typeof DAYS)[number], z.ZodArray<typeof range>>),
});

export async function saveOpeningHours(input: z.input<typeof hoursInput>) {
  return run(async () => {
    const d = hoursInput.parse(input);
    const hours = Object.fromEntries(DAYS.map((day) => [day, [...d.hours[day]].sort((a, b) => a[0].localeCompare(b[0]))]));
    const r = await restaurantAction(d.restaurantId);
    await r.rdb.restaurant.update({ where: { id: d.restaurantId }, data: { openingHours: hours } });
    invalidateCatalog(d.restaurantId);
    revalidateAll(r.restaurant.slug);
  });
}

// ───────────────────────────── Fiscal ─────────────────────────────

const CURRENCIES = ["EUR", "GBP", "CHF", "USD"] as const;

const fiscalInput = z.object({
  restaurantId: z.string(),
  vatRate: z.coerce.number().int("El IVA debe ser un número entero").min(0, "Entre 0 y 30 %").max(30, "Entre 0 y 30 %"),
  currency: z.enum(CURRENCIES),
});

export async function saveFiscal(input: z.input<typeof fiscalInput>) {
  return run(async () => {
    const { restaurantId, ...d } = fiscalInput.parse(input);
    const r = await restaurantAction(restaurantId);
    await r.rdb.restaurant.update({ where: { id: restaurantId }, data: d });
    await audit(r.rctx, { action: "restaurant.fiscal_update", entity: "Restaurant", entityId: restaurantId, restaurantId, data: d });
    invalidateCatalog(restaurantId);
    revalidateAll(r.restaurant.slug);
  });
}

// ───────────────────────────── Ajustes (settings JSON) ─────────────────────────────

/** Merges a patch into the stored settings JSON (only keys explicitly set are stored) and validates it. */
async function mergeSettings(restaurantId: string, patch: Record<string, unknown>) {
  const r = await restaurantAction(restaurantId);
  const current = r.restaurant.settings && typeof r.restaurant.settings === "object" && !Array.isArray(r.restaurant.settings) ? (r.restaurant.settings as Record<string, unknown>) : {};
  const merged = { ...current, ...patch };
  const parsed = restaurantSettingsSchema.parse(merged);
  const stored = Object.fromEntries(Object.keys(merged).filter((k) => k in parsed).map((k) => [k, parsed[k as keyof typeof parsed]]));
  await r.rdb.restaurant.update({ where: { id: restaurantId }, data: { settings: stored } });
  return r;
}

const localesInput = z.object({
  restaurantId: z.string(),
  locales: z.array(z.enum(LOCALES)).min(1, "Activa al menos un idioma"),
  defaultLocale: z.enum(LOCALES),
});

export async function saveLocales(input: z.input<typeof localesInput>) {
  return run(async () => {
    const d = localesInput.parse(input);
    if (!d.locales.includes(d.defaultLocale)) throw new AppError("El idioma por defecto debe estar activado", "VALIDATION");
    const locales = LOCALES.filter((l) => d.locales.includes(l));
    const r = await mergeSettings(d.restaurantId, { defaultLocale: d.defaultLocale });
    await r.rdb.restaurant.update({ where: { id: d.restaurantId }, data: { locales } });
    invalidateCatalog(d.restaurantId);
    revalidateAll(r.restaurant.slug);
  });
}

const operationInput = restaurantSettingsSchema
  .pick({
    staffInactivityMinutes: true,
    pinRotationMinutes: true,
    kioskIdleSeconds: true,
    autoPrintRounds: true,
    printBillAtCashier: true,
    printWaiterDrinks: true,
    kdsWarnMinutes: true,
    kdsLateMinutes: true,
    maxExtraDevices: true,
    allowGuestJoin: true,
    allowCodeEntry: true,
    heightHelp: true,
  })
  .partial()
  .extend({ restaurantId: z.string() });

export async function saveOperation(input: z.input<typeof operationInput>) {
  return run(async () => {
    const { restaurantId, ...patch } = operationInput.parse(input);
    const r0 = await restaurantAction(restaurantId);
    const next = { ...r0.settings, ...patch };
    if (next.kdsLateMinutes <= next.kdsWarnMinutes) throw new AppError("El aviso «con retraso» debe ser mayor que el de «atención»", "VALIDATION");
    const r = await mergeSettings(restaurantId, patch);
    await audit(r.rctx, { action: "restaurant.settings_update", entity: "Restaurant", entityId: restaurantId, restaurantId, data: patch });
    invalidateCatalog(restaurantId);
    revalidateAll(r.restaurant.slug);
  });
}

// ───────────────────────────── Seguridad ─────────────────────────────

function validIpOrCidr(s: string) {
  const [ip, prefix, ...rest] = s.split("/");
  if (rest.length) return false;
  const v = isIP(ip);
  if (!v) return false;
  if (prefix === undefined) return true;
  if (!/^\d{1,3}$/.test(prefix)) return false;
  return Number(prefix) <= (v === 4 ? 32 : 128);
}

const securityInput = z
  .object({
    restaurantId: z.string(),
    geoFenceEnabled: z.boolean(),
    geoFenceRadiusM: z.coerce.number().int("Radio en metros enteros").min(25, "Mínimo 25 m").max(5000, "Máximo 5.000 m"),
    lat: z.number().min(-90, "Latitud no válida").max(90, "Latitud no válida").nullable(),
    lng: z.number().min(-180, "Longitud no válida").max(180, "Longitud no válida").nullable(),
    allowedPublicIps: z.array(z.string().trim().min(1)).max(20, "Máximo 20 IPs"),
  })
  .refine((d) => !d.geoFenceEnabled || (d.lat != null && d.lng != null), { message: "Indica la ubicación del local para activar la geovalla", path: ["lat"] });

export async function saveSecurity(input: z.input<typeof securityInput>) {
  return run(async () => {
    const { restaurantId, ...d } = securityInput.parse(input);
    const bad = d.allowedPublicIps.find((ip) => !validIpOrCidr(ip));
    if (bad) throw new AppError(`«${bad}» no es una IP ni un rango CIDR válido`, "VALIDATION");
    const r = await restaurantAction(restaurantId);
    const allowedPublicIps = [...new Set(d.allowedPublicIps)];
    await r.rdb.restaurant.update({ where: { id: restaurantId }, data: { ...d, allowedPublicIps } });
    await audit(r.rctx, { action: "restaurant.security_update", entity: "Restaurant", entityId: restaurantId, restaurantId, data: { ...d, allowedPublicIps } });
    revalidateAll(r.restaurant.slug);
  });
}

const LOOPBACK = /^(127\.|::1$|::ffff:127\.)/;
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::ffff:(10\.|192\.168\.)|f[cd][0-9a-f]{2}:|fe80:)/i;

/** The public IP this request comes from (as seen by the server, behind the proxy). */
export async function detectMyIp(restaurantId: string) {
  return run(async () => {
    await restaurantAction(restaurantId);
    const raw = await clientIp();
    const ip = raw?.replace(/^::ffff:(?=\d+\.)/, "") ?? null;
    if (!ip || !isIP(ip)) throw new AppError("No hemos podido detectar tu IP. Escríbela a mano (puedes consultarla en cualquier web de «cuál es mi IP»).", "NO_IP");
    if (LOOPBACK.test(ip)) throw new AppError(`Estás accediendo desde este mismo equipo (${ip}). Abre el panel desde la red del restaurante para detectar su IP pública.`, "LOCAL_IP");
    return { ip, private: PRIVATE.test(ip) };
  });
}

// ───────────────────────────── Integraciones ─────────────────────────────

const integrationInput = z.object({
  restaurantId: z.string(),
  posWebhookUrl: z
    .string()
    .trim()
    .refine((v) => v === "" || /^https?:\/\/[^\s]+$/i.test(v), "La URL debe empezar por https://")
    .refine((v) => v === "" || z.string().url().safeParse(v).success, "URL no válida"),
  posWebhookSecret: z.string().trim().max(200, "Máximo 200 caracteres"),
});

export async function saveIntegration(input: z.input<typeof integrationInput>) {
  return run(async () => {
    const { restaurantId, ...d } = integrationInput.parse(input);
    const r = await mergeSettings(restaurantId, d);
    await audit(r.rctx, { action: "restaurant.pos_webhook_update", entity: "Restaurant", entityId: restaurantId, restaurantId, data: { url: d.posWebhookUrl, secretSet: !!d.posWebhookSecret } });
    revalidateAll(r.restaurant.slug);
  });
}

/** Sends a sample "bill.paid" payload signed exactly like WebhookPos (HMAC-SHA256 hex). */
export async function testPosWebhook(input: z.input<typeof integrationInput>) {
  return run(async () => {
    const d = integrationInput.parse(input);
    if (!d.posWebhookUrl) throw new AppError("Escribe la URL del webhook", "VALIDATION");
    const r = await restaurantAction(d.restaurantId);
    const now = new Date();
    const opened = new Date(now.getTime() - 75 * 60_000);
    const bill = computeBill({
      session: { adults: 2, children: 1, infants: 0, adultPriceSnapshot: 2690, childPriceSnapshot: 1490, infantPriceSnapshot: 0, menuNameSnapshot: "Infinity · All you can eat", vatRateSnapshot: r.restaurant.vatRate },
      items: [
        { productId: "test_toro", productName: "Nigiri de toro", productNumber: 201, qty: 2, unitPrice: 350, priceMode: "SUPPLEMENT", status: "SERVED" },
        { productId: "test_agua", productName: "Agua mineral 50 cl", productNumber: null, qty: 3, unitPrice: 200, priceMode: "A_LA_CARTE", status: "SERVED" },
      ],
      extras: [],
      discounts: [],
      payments: [],
    });
    bill.paid = bill.total;
    bill.due = 0;
    const payload: PosBillPayload & { test: true } = {
      event: "bill.paid",
      test: true,
      restaurant: { id: r.restaurant.id, name: r.restaurant.name },
      session: { id: "test_session", table: "C4", openedAt: opened.toISOString(), closedAt: now.toISOString(), guests: { adults: 2, children: 1, infants: 0 } },
      bill,
      payments: [{ amount: bill.total, method: "CARD", paidAt: now.toISOString() }],
    };
    const body = JSON.stringify(payload);
    const sig = createHmac("sha256", d.posWebhookSecret || "unsigned").update(body).digest("hex");
    const started = Date.now();
    try {
      const res = await fetch(d.posWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-BuffetApp-Signature": `sha256=${sig}`, "X-BuffetApp-Test": "1" },
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      return { ok: res.ok, status: res.status, ms: Date.now() - started };
    } catch (e) {
      const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      throw new AppError(timeout ? "El TPV no respondió en 8 segundos" : "No se pudo conectar con la URL del webhook", "WEBHOOK_UNREACHABLE");
    }
  });
}

// ───────────────────────────── Peligro ─────────────────────────────

export async function deleteRestaurant(input: { restaurantId: string; confirmName: string }) {
  const result = await run(async () => {
    const d = z.object({ restaurantId: z.string(), confirmName: z.string() }).parse(input);
    const r = await restaurantAction(d.restaurantId, "restaurant.create");
    if (r.role !== "OWNER" && r.role !== "ADMIN") throw new AppError("Solo el propietario o un administrador pueden eliminar un restaurante", "FORBIDDEN", 403);
    if (d.confirmName.trim() !== r.restaurant.name.trim()) throw new AppError("El nombre no coincide", "VALIDATION");
    // TableSession → BuffetMenu and OrderItem → Product are ON DELETE RESTRICT: remove service history first.
    await prisma.$transaction(async (tx) => {
      await tx.orderItem.deleteMany({ where: { order: { restaurantId: d.restaurantId } } });
      await tx.tableSession.deleteMany({ where: { restaurantId: d.restaurantId } });
      await tx.restaurant.delete({ where: { id: d.restaurantId } });
    });
    await audit(r.rctx, { action: "restaurant.delete", entity: "Restaurant", entityId: d.restaurantId, data: { name: r.restaurant.name, slug: r.restaurant.slug } });
    await syncRestaurantQuantity(r.restaurant.organizationId);
    invalidateCatalog(d.restaurantId);
  });
  if (!result.ok) return result;
  revalidatePath("/app", "layout");
  redirect("/app");
}
