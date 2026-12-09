/**
 * Spec §13, scenarios 3–7 and the first half of 8: one full service on table C4.
 * Waiter tablet opens C4 → fixed kiosk wakes up → phones join with the rotating PIN → shared cart,
 * round limits and interval → KDS → bill → cashier → devices revoked.
 */
import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { PIN, SATURDAY_21H, activeSession, addByNumber, alerts, cartPanel, advanceClock, freeTables, money, newPage, pair, resetLimits, setClock, staffTablet, table, typePin } from "./helpers";

test.describe.configure({ mode: "serial" });

let staff: Page, kiosk: Page, phone: Page;
const contexts: BrowserContext[] = [];
let tablePin = "";
let qrToken = "";
let sessionId = "";

/** Closes the phone's cart sheet (the kiosk's cart is a side panel). */
async function closeCart(p: Page) {
  if (await p.getByRole("dialog").count()) {
    await p.keyboard.press("Escape");
    await expect(p.getByRole("dialog")).toHaveCount(0);
  }
}

test.beforeAll(async ({ request }) => {
  await setClock(request, SATURDAY_21H);
  await resetLimits(request);
  await freeTables("C4");
  qrToken = (await table("C4")).qrToken;
});

test.afterAll(async ({ request }) => {
  await Promise.all(contexts.map((c) => c.close()));
  await setClock(request, null);
});

test("3 · el camarero abre C4 (2 adultos + 1 niño, Infinity, sábado 21:00) y el kiosko se activa solo", async ({ browser }) => {
  const k = await newPage(browser);
  contexts.push(k.ctx);
  kiosk = k.page;
  await pair(kiosk, "KIOSC4", /\/kiosk/);
  await expect(kiosk.getByTestId("kiosk-waiting")).toBeVisible();

  const s = await staffTablet(browser, PIN.laura);
  contexts.push(s.ctx);
  staff = s.page;
  await staff.getByTestId("table-C4").click();
  const dialog = staff.getByRole("dialog");
  await dialog.getByRole("button", { name: "Añadir niños" }).click();
  const infinity = dialog.getByTestId("open-menu-Infinity · All you can eat");
  await infinity.click();
  await expect(infinity).toContainText("26,90 €");
  await expect(infinity).toContainText("14,90 €");
  await expect(dialog.getByTestId("open-table-submit")).toContainText("3 pax · 68,70 €");
  await dialog.getByTestId("open-table-submit").click();
  await expect(staff.getByTestId("session-pin")).toBeVisible();
  tablePin = (await staff.getByTestId("session-pin").innerText()).replace(/\D/g, "");
  expect(tablePin).toMatch(/^\d{4}$/);

  // The fixed kiosk of C4 switches to the menu by itself (SSE), without a reload.
  await expect(kiosk.getByTestId("guest-table")).toContainText("C4", { timeout: 20_000 });
  await expect(kiosk.getByTestId("kiosk-pin-button")).toContainText(tablePin);
  sessionId = (await activeSession("C4"))!.id;
});

test("4 · un móvil sin PIN queda bloqueado; con el PIN entra; 5 PIN incorrectos bloquean", async ({ browser, request }) => {
  // Without a PIN: the session URL alone gives nothing.
  const intruder = await newPage(browser, { mobile: true });
  contexts.push(intruder.ctx);
  await intruder.page.goto(`/s/${sessionId}`);
  await expect(intruder.page.getByTestId("not-joined")).toBeVisible();
  await expect(intruder.page.getByTestId("guest-table")).toHaveCount(0);

  // With the right PIN: in.
  const m = await newPage(browser, { mobile: true });
  contexts.push(m.ctx);
  phone = m.page;
  await phone.goto(`/t/${qrToken}`);
  await typePin(phone, tablePin);
  await phone.waitForURL(/\/s\//);
  await expect(phone.getByTestId("guest-table")).toContainText("C4");

  // Five wrong PINs from another phone: locked, even with the right PIN afterwards.
  await intruder.page.goto(`/t/${qrToken}`);
  const wrong = tablePin === "0000" ? "1111" : "0000";
  for (let i = 1; i <= 4; i++) {
    await typePin(intruder.page, wrong);
    await expect(alerts(intruder.page)).toContainText(`Te quedan ${5 - i} intentos`);
  }
  await typePin(intruder.page, wrong);
  await expect(alerts(intruder.page)).toContainText("Demasiados intentos");
  await typePin(intruder.page, tablePin);
  await expect(alerts(intruder.page)).toContainText("Demasiados intentos");
  await expect(intruder.page).toHaveURL(/\/t\//);
  await resetLimits(request);
});

test("5 · carrito compartido kiosko ↔ móvil, límite de 12 platos y cuenta atrás entre rondas", async ({ request }) => {
  // 6 uramaki (sushi) from the kiosk, 6 starters (hot) + 1 soup from the phone = 13 dishes.
  await addByNumber(kiosk, 91, 6);
  await addByNumber(phone, 1, 6);
  await addByNumber(phone, 21, 1);

  const kCart = await cartPanel(kiosk);
  await expect(kCart.getByTestId("cart-line")).toHaveCount(3);
  const pCart = await cartPanel(phone);
  await expect(pCart.getByTestId("cart-line")).toHaveCount(3);

  // 13 > 4 per person × 3 people → clear error and send disabled.
  await expect(kCart.getByRole("alert")).toContainText("Máximo 4 platos por persona y ronda");
  await expect(kCart.getByTestId("send-round")).toBeDisabled();

  // Remove the soup from the phone → 12 dishes → the kiosk can send.
  const soup = pCart.getByTestId("cart-line").filter({ hasText: /sopa/i });
  await soup.getByRole("button", { name: "−" }).click();
  await expect(kCart.getByTestId("cart-line")).toHaveCount(2);
  await expect(kCart.getByRole("alert")).toHaveCount(0);
  await expect(kCart.getByTestId("send-round")).toBeEnabled();
  await kCart.getByTestId("send-round").click();
  await expect(kCart.getByTestId("cart-line")).toHaveCount(0);
  await expect(pCart.getByTestId("cart-line")).toHaveCount(0);
  await closeCart(phone);

  // Next round before 8 minutes → countdown, send disabled.
  await addByNumber(kiosk, 201, 1); // Nigiri de toro (+3,50 € supplement)
  await expect(kCart.getByTestId("cart-countdown")).toBeVisible();
  await expect(kiosk.getByTestId("round-countdown")).toBeVisible();
  await expect(kCart.getByTestId("send-round")).toBeDisabled();

  // Advance the server clock: allowed again.
  await advanceClock(request, 8);
  await kiosk.reload();
  await expect(kCart.getByTestId("cart-countdown")).toHaveCount(0);
  await expect(kCart.getByTestId("send-round")).toBeEnabled();
});

test("6 · el KDS recibe la comanda → preparando → listo, y el comensal lo ve en vivo", async ({ browser }) => {
  const k = await newPage(browser);
  contexts.push(k.ctx);
  const kds = k.page;
  await pair(kds, "KDSALL", /\/kds/);
  await typePin(kds, PIN.chen);
  const cards = kds.locator('[data-testid="kds-order-card"][data-table="C4"]');
  await expect(cards.first()).toBeVisible();

  await phone.getByRole("button", { name: "Rondas", exact: true }).click();
  const statuses = phone.getByTestId("item-status");
  await expect(statuses.first()).toHaveAttribute("data-status", "PENDING");

  const n = await cards.count();
  for (let i = 0; i < n; i++) await cards.nth(i).getByTestId("kds-start-all").click();
  await expect(statuses.first()).toHaveAttribute("data-status", "PREPARING");
  await expect(phone.getByTestId("item-status").filter({ hasText: "Preparando" }).first()).toBeVisible();

  for (let i = 0; i < n; i++) await kds.locator('[data-testid="kds-order-card"][data-table="C4"][data-column]:not([data-column="READY"])').first().getByTestId("kds-ready").click();
  await expect(phone.locator('[data-testid="item-status"]:not([data-status="READY"])')).toHaveCount(0);
  await expect(phone.getByTestId("item-status").filter({ hasText: "Listo" }).first()).toBeVisible();

  // The sound control stays in the header after the first tap and the mute choice survives a reload.
  const sound = kds.getByTestId("kds-sound-toggle");
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await kds.reload();
  await expect(kds.getByTestId("kds-sound-toggle")).toHaveAttribute("aria-pressed", "false");
  await k.ctx.close();
});

test("7 · suplemento + 2 bebidas → cuenta correcta → caja cobra → dispositivos revocados y kiosko a portada", async ({ browser }) => {
  // Round 2: Nigiri de toro (already in the cart) + 2 waters.
  await kiosk.getByTestId("guest-search").fill("Agua mineral 50");
  const water = kiosk.getByTestId("product-card").filter({ hasText: "Agua mineral 50 cl" }).first();
  await water.getByTestId("product-add").click();
  await water.getByTestId("product-add").click();
  await kiosk.getByTestId("guest-search").fill("");
  const kCart = await cartPanel(kiosk);
  await expect(kCart.getByTestId("cart-line")).toHaveCount(2);
  await kCart.getByTestId("send-round").click();
  await expect(kCart.getByTestId("cart-line")).toHaveCount(0);

  // 2 × 26,90 + 14,90 + 3,50 (toro) + 2 × 2,00 (water) = 76,20 €
  await kiosk.getByRole("button", { name: /^Cuenta/ }).click();
  await expect(kiosk.getByTestId("bill-total")).toHaveText(/76,20/);
  await phone.getByRole("button", { name: "Cuenta", exact: true }).click();
  await expect(phone.getByTestId("bill-total")).toHaveText(/76,20/);

  await phone.getByTestId("request-bill").click();
  await phone.getByTestId("confirm-bill").click();
  await expect(phone.getByTestId("bill-requested-screen")).toBeVisible();
  await expect(kiosk.getByTestId("bill-requested-screen")).toBeVisible();

  // Cashier collects it.
  const c = await newPage(browser);
  contexts.push(c.ctx);
  const cashier = c.page;
  await pair(cashier, "CAJA01", /\/cashier/);
  await typePin(cashier, PIN.ana);
  await cashier.locator('[data-testid="cashier-session-row"][data-table="C4"]').click();
  await expect(cashier.getByTestId("cashier-total")).toHaveText(/76,20/);
  expect(money(await cashier.getByTestId("cashier-total").innerText())).toBe(76.2);
  await cashier.getByTestId("cashier-pay").click();
  await cashier.getByTestId("cashier-method-cash").click();
  await cashier.getByTestId("cashier-cash-tendered").fill("80");
  await expect(cashier.getByTestId("cashier-change")).toHaveText(/3,80/);
  await cashier.getByTestId("cashier-pay-confirm").click();
  await expect(cashier.getByTestId("cashier-paid")).toBeVisible();

  // Phones are revoked, the kiosk goes back to its waiting screen.
  await expect(phone.getByTestId("ended-screen")).toBeVisible({ timeout: 20_000 });
  await expect(kiosk.getByTestId("kiosk-waiting")).toBeVisible({ timeout: 20_000 });
  await phone.goto(`/s/${sessionId}`);
  await expect(phone.getByTestId("guest-table")).toHaveCount(0);
  expect((await activeSession("C4"))).toBeNull();
});

test("8a · la URL QR de una mesa cerrada no permite pedir", async ({ browser }) => {
  const m = await newPage(browser, { mobile: true });
  contexts.push(m.ctx);
  await m.page.goto(`/t/${qrToken}`);
  await expect(m.page.getByTestId("table-not-open")).toBeVisible();
  await expect(m.page.getByTestId("product-add")).toHaveCount(0);
  // Even the old session URL of a phone that had joined is dead.
  await phone.goto(`/t/${qrToken}`);
  await expect(phone.getByTestId("table-not-open")).toBeVisible();
});
