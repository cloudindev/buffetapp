import { createCipheriv, randomBytes } from "node:crypto";
import { expect, type Browser, type BrowserContext, type Page, type APIRequestContext } from "@playwright/test";
import { Pool } from "pg";
import { BASE_URL, E2E_DATABASE_URL } from "./env";

export const SLUG = "perla-sushi";
export const DEMO = { email: "demo@buffetapp.es", password: process.env.DEMO_PASSWORD ?? "Demo2026!" };
export const PIN = { laura: "1111", marcos: "2222", chen: "3333", ana: "4444", pablo: "9999" } as const;
/** Saturday 5 Dec 2026, 21:00 Europe/Madrid → "Fin de semana" Infinity price (26,90 € / 14,90 €). */
export const SATURDAY_21H = "2026-12-05T20:00:00.000Z";

// ── Database (direct access for fixtures and assertions) ─────────────────────────────────────
let pool: Pool | null = null;
export function db() {
  pool ??= new Pool({ connectionString: E2E_DATABASE_URL, max: 2 });
  return pool;
}
export async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db().query(sql, params)).rows as T[];
}
export async function restaurantId() {
  const [r] = await q<{ id: string }>(`SELECT id FROM "Restaurant" WHERE slug = $1`, [SLUG]);
  return r!.id;
}
export async function table(code: string) {
  const [t] = await q<{ id: string; qrToken: string; code: string }>(
    `SELECT t.id, t."qrToken", t.code FROM "Table" t JOIN "Restaurant" r ON r.id = t."restaurantId" WHERE r.slug = $1 AND t.code = $2`,
    [SLUG, code],
  );
  if (!t) throw new Error(`Table ${code} not found`);
  return t;
}
export async function activeSession(code: string) {
  const t = await table(code);
  const [s] = await q<{ id: string; status: string; openedByStaffId: string | null }>(
    `SELECT id, status, "openedByStaffId" FROM "TableSession" WHERE "tableId" = $1 AND status IN ('OPEN','BILL_REQUESTED') ORDER BY "openedAt" DESC LIMIT 1`,
    [t.id],
  );
  return s ?? null;
}

// ── Test API (clock + rate-limit reset) ─────────────────────────────────────────────────────
export async function setClock(request: APIRequestContext, at: string | null) {
  const r = await request.post("/api/test/clock", { data: { at } });
  expect(r.ok(), "test clock API (ALLOW_TEST_API=1)").toBeTruthy();
}
export async function advanceClock(request: APIRequestContext, minutes: number) {
  const r = await request.post("/api/test/clock", { data: { advanceMinutes: minutes } });
  expect(r.ok()).toBeTruthy();
}
export async function resetLimits(request: APIRequestContext) {
  const r = await request.post("/api/test/reset");
  expect(r.ok()).toBeTruthy();
}

/** Cancels any open session on the given tables so every scenario starts from a free table. */
export async function freeTables(...codes: string[]) {
  const rid = await restaurantId();
  await q(
    `UPDATE "TableSession" s SET status = 'CANCELLED', "closedAt" = now() FROM "Table" t
     WHERE s."tableId" = t.id AND t."restaurantId" = $1 AND t.code = ANY($2) AND s.status IN ('OPEN','BILL_REQUESTED')`,
    [rid, codes],
  );
  await q(`UPDATE "Device" SET "assignedTableId" = NULL WHERE "restaurantId" = $1 AND mode = 'ROAMING'`, [rid]);
}

// ── Browser helpers ─────────────────────────────────────────────────────────────────────────
export async function newPage(browser: Browser, opts: { mobile?: boolean; locale?: string } = {}): Promise<{ ctx: BrowserContext; page: Page }> {
  const locale = opts.locale ?? "es-ES";
  const ctx = await browser.newContext(
    opts.mobile
      ? { baseURL: BASE_URL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale, timezoneId: "Europe/Madrid" }
      : { baseURL: BASE_URL, viewport: { width: 1280, height: 860 }, locale, timezoneId: "Europe/Madrid" },
  );
  const page = await ctx.newPage();
  return { ctx, page };
}

/** Pairs this browser as a device with a seed pairing code (KIOSC4, STAFF1, KDSALL, CAJA01…). */
export async function pair(page: Page, code: string, expectPath: RegExp) {
  await page.goto(`/pair?code=${code}`);
  await page.getByRole("button", { name: "Emparejar" }).click();
  await page.waitForURL(expectPath);
}

/**
 * Types a PIN on a PinPad. The first digit is retried until the pad shows it (a key pressed
 * before hydration is lost); the pad auto-submits at full length, Enter covers longer pads.
 */
export async function typePin(page: Page, pin: string) {
  const dots = page.getByRole("status", { name: /de \d cifras/ });
  await expect(dots).toBeVisible();
  await expect(async () => {
    if ((await dots.getAttribute("aria-label"))?.startsWith("0 ")) await page.keyboard.press(pin[0]!);
    await expect(dots).toHaveAttribute("aria-label", /^1 de/, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  for (const d of pin.slice(1)) await page.keyboard.press(d);
  const full = await dots.getAttribute("aria-label");
  if (full && !full.startsWith("0 ")) await page.keyboard.press("Enter");
}

/** Waiter tablet: pair (STAFF1) and log in with a staff PIN. */
export async function staffTablet(browser: Browser, pin: string = PIN.laura) {
  const { ctx, page } = await newPage(browser);
  await pair(page, "STAFF1", /\/staff/);
  await typePin(page, pin);
  await expect(page.getByTestId("table-C1")).toBeVisible();
  return { ctx, page };
}

export async function backofficeLogin(page: Page, email = DEMO.email, password = DEMO.password) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: /^Entrar/ }).click();
  await page.waitForURL(/\/app\//);
}

/** Opens a table from the waiter tablet: adults/children steppers + menu (Infinity by default). */
export async function openTable(page: Page, code: string, g: { adults?: number; children?: number } = {}, menu = "Infinity · All you can eat", opts: { close?: boolean } = {}) {
  await page.getByTestId(`table-${code}`).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: `Abrir mesa ${code}` })).toBeVisible();
  const adults = g.adults ?? 2;
  const children = g.children ?? 0;
  for (let i = 2; i > adults; i--) await dialog.getByRole("button", { name: "Quitar adultos" }).click();
  for (let i = 2; i < adults; i++) await dialog.getByRole("button", { name: "Añadir adultos" }).click();
  for (let i = 0; i < children; i++) await dialog.getByRole("button", { name: "Añadir niños" }).click();
  await dialog.getByTestId(`open-menu-${menu}`).click();
  await dialog.getByTestId("open-table-submit").click();
  await expect(page.getByTestId("session-pin")).toBeVisible();
  const pin = (await page.getByTestId("session-pin").innerText()).replace(/\D/g, "");
  if (opts.close !== false) {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  return { pin };
}

/** Visible app alerts (Next's route announcer also has role=alert). */
export function alerts(page: Page) {
  return page.locator('[role="alert"]:not(#__next-route-announcer__)');
}

/**
 * The shared cart panel: a side panel on the kiosk, a bottom sheet on phones (opened here).
 * Scoping matters: on phones the hidden side panel is also in the DOM.
 */
export async function cartPanel(page: Page) {
  const open = page.getByTestId("open-cart");
  if (await open.isVisible()) {
    if (!(await page.getByRole("dialog").count())) await open.click();
    return page.getByRole("dialog");
  }
  return page.locator("aside").filter({ has: page.getByTestId("send-round") });
}

/** Sends the current cart as a round and waits until the cart is empty. */
export async function sendRound(page: Page) {
  const panel = await cartPanel(page);
  await panel.getByTestId("send-round").click();
  await expect(panel.getByTestId("cart-line")).toHaveCount(0);
  if (await page.getByRole("dialog").count()) await page.keyboard.press("Escape");
}

export function money(text: string) {
  return Number(text.replace(/[^\d,]/g, "").replace(",", "."));
}

/** Adds a product to the guest cart by its menu number using the numpad. */
export async function addByNumber(page: Page, n: number, qty = 1) {
  await page.getByTestId("open-numpad").click();
  const pad = page.getByRole("dialog");
  for (const d of String(n)) await pad.getByRole("button", { name: d, exact: true }).click();
  await expect(pad.getByTestId("numpad-display")).toHaveText(String(n));
  for (let i = 1; i < qty; i++) await pad.getByRole("button", { name: "+", exact: true }).click();
  await pad.getByTestId("numpad-add").click();
  await page.keyboard.press("Escape");
  await expect(pad).toBeHidden();
}

// ── NFC SUN (NTAG 424 DNA) tag simulation, independent of the app's server-only modules ─────
function aesEcb(key: Buffer, block: Buffer) {
  const c = createCipheriv("aes-128-ecb", key, null);
  c.setAutoPadding(false);
  return Buffer.concat([c.update(block), c.final()]);
}
function shl(b: Buffer) {
  const o = Buffer.alloc(b.length);
  for (let i = 0; i < b.length; i++) o[i] = ((b[i]! << 1) & 0xff) | (i + 1 < b.length ? b[i + 1]! >> 7 : 0);
  return o;
}
function cmac(key: Buffer, msg: Buffer) {
  const l = aesEcb(key, Buffer.alloc(16));
  const k1 = shl(l);
  if (l[0]! & 0x80) k1[15]! ^= 0x87;
  const k2 = shl(k1);
  if (k1[0]! & 0x80) k2[15]! ^= 0x87;
  const n = Math.max(1, Math.ceil(msg.length / 16));
  const complete = msg.length > 0 && msg.length % 16 === 0;
  const last = Buffer.alloc(16);
  if (complete) msg.subarray((n - 1) * 16).copy(last);
  else {
    const rest = msg.subarray((n - 1) * 16);
    rest.copy(last);
    last[rest.length] = 0x80;
  }
  const lastX = Buffer.alloc(16);
  for (let i = 0; i < 16; i++) lastX[i] = last[i]! ^ (complete ? k1 : k2)[i]!;
  let x = Buffer.alloc(16);
  for (let b = 0; b < n - 1; b++) {
    const blk = msg.subarray(b * 16, b * 16 + 16);
    const y = Buffer.alloc(16);
    for (let i = 0; i < 16; i++) y[i] = x[i]! ^ blk[i]!;
    x = aesEcb(key, y);
  }
  const y = Buffer.alloc(16);
  for (let i = 0; i < 16; i++) y[i] = x[i]! ^ lastX[i]!;
  return aesEcb(key, y);
}

/** Builds the `?picc_data=…&cmac=…` a real tag would append for the given read counter. */
export function sunParams(keys: { metaKey: string; fileKey: string }, uidHex: string, counter: number) {
  const uid = Buffer.from(uidHex, "hex");
  const ctr = Buffer.alloc(3);
  ctr.writeUIntLE(counter, 0, 3);
  const plain = Buffer.concat([Buffer.from([0xc7]), uid, ctr, Buffer.alloc(5)]);
  const enc = createCipheriv("aes-128-cbc", Buffer.from(keys.metaKey, "hex"), Buffer.alloc(16));
  enc.setAutoPadding(false);
  const picc = Buffer.concat([enc.update(plain), enc.final()]);
  const sv2 = Buffer.concat([Buffer.from([0x3c, 0xc3, 0x00, 0x01, 0x00, 0x80]), uid, ctr]);
  const session = cmac(Buffer.from(keys.fileKey, "hex"), sv2);
  const full = cmac(session, Buffer.alloc(0));
  const mac = Buffer.alloc(8);
  for (let i = 0; i < 8; i++) mac[i] = full[2 * i + 1]!;
  return `picc_data=${picc.toString("hex").toUpperCase()}&cmac=${mac.toString("hex").toUpperCase()}`;
}

/** Same at-rest format as src/server/nfc/keys.ts (`v1.<iv>.<tag>.<ct>`, AES-256-GCM, AAD "v1"). */
export function encryptTagKeysForTest(keys: { metaKey: string; fileKey: string }) {
  const master = Buffer.from(process.env.NFC_MASTER_KEY ?? "", "base64");
  if (master.length !== 32) throw new Error("NFC_MASTER_KEY (base64, 32 bytes) must be set for the E2E run");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", master, iv);
  c.setAAD(Buffer.from("v1"));
  const ct = Buffer.concat([c.update(JSON.stringify(keys), "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

/** Configures a table as an NTAG 424 DNA SUN tag with fresh keys; returns what a tag would hold. */
export async function provisionSunTag(code: string) {
  const keys = { metaKey: randomBytes(16).toString("hex").toUpperCase(), fileKey: randomBytes(16).toString("hex").toUpperCase() };
  const uid = randomBytes(7).toString("hex").toUpperCase();
  const t = await table(code);
  await q(`UPDATE "Table" SET "nfcMode" = 'SUN', "nfcKeyEnc" = $2, "nfcUid" = $3, "nfcLastCounter" = 0 WHERE id = $1`, [t.id, encryptTagKeysForTest(keys), uid]);
  return { keys, uid };
}
