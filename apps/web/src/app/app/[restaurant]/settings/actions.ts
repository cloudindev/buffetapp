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
import { getAdminT, type AdminT } from "@/i18n/admin";
import type { PosBillPayload } from "@/server/services/pos";
import { computeBill } from "@/domain/bill";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const makeHhmm = (t: AdminT) => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, t("actions.invalidTime"));

function revalidateAll(slug: string) {
  revalidatePath(`/app/${slug}`, "layout");
}

// ───────────────────────────── Marca ─────────────────────────────

const makeBrandInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string(),
    name: z.string().trim().min(2, t("actions.nameMin")).max(80, t("actions.max80")),
    address: z.string().trim().max(160, t("actions.max160")).transform((v) => v || null),
    brandColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, t("actions.invalidColor"))
      .nullable(),
  });

export async function saveBrand(input: z.input<ReturnType<typeof makeBrandInput>>) {
  return run(async () => {
    const t = await getAdminT("settings");
    const { restaurantId, ...d } = makeBrandInput(t).parse(input);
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
    const t = await getAdminT("settings");
    const restaurantId = z.string().parse(form.get("restaurantId"));
    const kind = z.enum(["logo", "cover"]).parse(form.get("kind"));
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new AppError(t("actions.selectImage"), "VALIDATION");
    if (!file.type.startsWith("image/")) throw new AppError(t("actions.notImage"), "VALIDATION");
    if (file.size > MAX_IMAGE_BYTES) throw new AppError(t("actions.tooLarge"), "VALIDATION");
    const r = await restaurantAction(restaurantId);
    let processed;
    try {
      processed = await processImage(Buffer.from(await file.arrayBuffer()), { prefix: `r/${restaurantId}/brand`, aspect: kind === "logo" ? 1 : 3 });
    } catch {
      throw new AppError(t("actions.badImage"), "BAD_IMAGE");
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

const makeHoursInput = (t: AdminT) => {
  const hhmm = makeHhmm(t);
  const range = z.tuple([hhmm, hhmm]).refine(([a, b]) => a !== b, t("actions.sameStartEnd"));
  return z.object({
    restaurantId: z.string(),
    hours: z.object(Object.fromEntries(DAYS.map((d) => [d, z.array(range).max(4, t("actions.maxRanges"))])) as Record<(typeof DAYS)[number], z.ZodArray<typeof range>>),
  });
};

export async function saveOpeningHours(input: z.input<ReturnType<typeof makeHoursInput>>) {
  return run(async () => {
    const t = await getAdminT("settings");
    const d = makeHoursInput(t).parse(input);
    const hours = Object.fromEntries(DAYS.map((day) => [day, [...d.hours[day]].sort((a, b) => a[0].localeCompare(b[0]))]));
    const r = await restaurantAction(d.restaurantId);
    await r.rdb.restaurant.update({ where: { id: d.restaurantId }, data: { openingHours: hours } });
    invalidateCatalog(d.restaurantId);
    revalidateAll(r.restaurant.slug);
  });
}

// ───────────────────────────── Fiscal ─────────────────────────────

const CURRENCIES = ["EUR", "GBP", "CHF", "USD"] as const;

const makeFiscalInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string(),
    vatRate: z.coerce.number().int(t("actions.vatInt")).min(0, t("actions.vatRange")).max(30, t("actions.vatRange")),
    currency: z.enum(CURRENCIES),
  });

export async function saveFiscal(input: z.input<ReturnType<typeof makeFiscalInput>>) {
  return run(async () => {
    const t = await getAdminT("settings");
    const { restaurantId, ...d } = makeFiscalInput(t).parse(input);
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

const makeLocalesInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string(),
    locales: z.array(z.enum(LOCALES)).min(1, t("actions.atLeastOneLocale")),
    defaultLocale: z.enum(LOCALES),
  });

export async function saveLocales(input: z.input<ReturnType<typeof makeLocalesInput>>) {
  return run(async () => {
    const t = await getAdminT("settings");
    const d = makeLocalesInput(t).parse(input);
    if (!d.locales.includes(d.defaultLocale)) throw new AppError(t("actions.defaultLocaleActive"), "VALIDATION");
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
    orderByNumber: true,
    dishNotes: true,
  })
  .partial()
  .extend({ restaurantId: z.string() });

export async function saveOperation(input: z.input<typeof operationInput>) {
  return run(async () => {
    const t = await getAdminT("settings");
    const { restaurantId, ...patch } = operationInput.parse(input);
    const r0 = await restaurantAction(restaurantId);
    const next = { ...r0.settings, ...patch };
    if (next.kdsLateMinutes <= next.kdsWarnMinutes) throw new AppError(t("actions.lateGtWarn"), "VALIDATION");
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

const makeSecurityInput = (t: AdminT) =>
  z
    .object({
      restaurantId: z.string(),
      geoFenceEnabled: z.boolean(),
      geoFenceRadiusM: z.coerce.number().int(t("actions.radiusInt")).min(25, t("actions.radiusMin")).max(5000, t("actions.radiusMax")),
      lat: z.number().min(-90, t("actions.latInvalid")).max(90, t("actions.latInvalid")).nullable(),
      lng: z.number().min(-180, t("actions.lngInvalid")).max(180, t("actions.lngInvalid")).nullable(),
      allowedPublicIps: z.array(z.string().trim().min(1)).max(20, t("actions.maxIps")),
    })
    .refine((d) => !d.geoFenceEnabled || (d.lat != null && d.lng != null), { message: t("actions.locationRequired"), path: ["lat"] });

export async function saveSecurity(input: z.input<ReturnType<typeof makeSecurityInput>>) {
  return run(async () => {
    const t = await getAdminT("settings");
    const { restaurantId, ...d } = makeSecurityInput(t).parse(input);
    const bad = d.allowedPublicIps.find((ip) => !validIpOrCidr(ip));
    if (bad) throw new AppError(t("actions.invalidIp", { ip: bad }), "VALIDATION");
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
    const t = await getAdminT("settings");
    await restaurantAction(restaurantId);
    const raw = await clientIp();
    const ip = raw?.replace(/^::ffff:(?=\d+\.)/, "") ?? null;
    if (!ip || !isIP(ip)) throw new AppError(t("actions.noIp"), "NO_IP");
    if (LOOPBACK.test(ip)) throw new AppError(t("actions.localIp", { ip }), "LOCAL_IP");
    return { ip, private: PRIVATE.test(ip) };
  });
}

// ───────────────────────────── Integraciones ─────────────────────────────

const makeIntegrationInput = (t: AdminT) =>
  z.object({
    restaurantId: z.string(),
    posWebhookUrl: z
      .string()
      .trim()
      .refine((v) => v === "" || /^https?:\/\/[^\s]+$/i.test(v), t("actions.urlHttps"))
      .refine((v) => v === "" || z.string().url().safeParse(v).success, t("actions.urlInvalid")),
    posWebhookSecret: z.string().trim().max(200, t("actions.max200")),
  });
type IntegrationInput = z.input<ReturnType<typeof makeIntegrationInput>>;

export async function saveIntegration(input: IntegrationInput) {
  return run(async () => {
    const t = await getAdminT("settings");
    const { restaurantId, ...d } = makeIntegrationInput(t).parse(input);
    const r = await mergeSettings(restaurantId, d);
    await audit(r.rctx, { action: "restaurant.pos_webhook_update", entity: "Restaurant", entityId: restaurantId, restaurantId, data: { url: d.posWebhookUrl, secretSet: !!d.posWebhookSecret } });
    revalidateAll(r.restaurant.slug);
  });
}

/** Sends a sample "bill.paid" payload signed exactly like WebhookPos (HMAC-SHA256 hex). */
export async function testPosWebhook(input: IntegrationInput) {
  return run(async () => {
    const t = await getAdminT("settings");
    const d = makeIntegrationInput(t).parse(input);
    if (!d.posWebhookUrl) throw new AppError(t("actions.urlRequired"), "VALIDATION");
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
      throw new AppError(timeout ? t("actions.webhookTimeout") : t("actions.webhookUnreachable"), "WEBHOOK_UNREACHABLE");
    }
  });
}

// ───────────────────────────── Peligro ─────────────────────────────

export async function deleteRestaurant(input: { restaurantId: string; confirmName: string }) {
  const result = await run(async () => {
    const t = await getAdminT("settings");
    const d = z.object({ restaurantId: z.string(), confirmName: z.string() }).parse(input);
    const r = await restaurantAction(d.restaurantId, "restaurant.create");
    if (r.role !== "OWNER" && r.role !== "ADMIN") throw new AppError(t("actions.deleteForbidden"), "FORBIDDEN", 403);
    if (d.confirmName.trim() !== r.restaurant.name.trim()) throw new AppError(t("actions.nameMismatch"), "VALIDATION");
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
