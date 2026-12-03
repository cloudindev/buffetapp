/**
 * Spec §13, scenario 2: create a product with a photo and allergens → it shows up on the kiosk
 * of an open table, live (menu.changed over SSE), with its photo and allergens.
 */
import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { PIN, SATURDAY_21H, SLUG, backofficeLogin, freeTables, newPage, openTable, pair, resetLimits, setClock, staffTablet } from "./helpers";

test("2 · producto con foto y alérgenos → aparece en el kiosko", async ({ browser, request }) => {
  await setClock(request, SATURDAY_21H);
  await resetLimits(request);
  await freeTables("C4");
  const name = `Poke de atún rojo ${String(Date.now()).slice(-4)}`;

  // Kiosk of C4 with the table open.
  const k = await newPage(browser);
  await pair(k.page, "KIOSC4", /\/kiosk/);
  const s = await staffTablet(browser, PIN.pablo);
  await openTable(s.page, "C4", { adults: 2 });
  await expect(k.page.getByTestId("guest-table")).toContainText("C4");

  // Backoffice: new product with photo + allergens.
  const bo = await newPage(browser);
  await backofficeLogin(bo.page);
  await bo.page.goto(`/app/${SLUG}/menu`);
  await bo.page.getByTestId("new-product").click();
  const dialog = bo.page.getByRole("dialog");
  await dialog.locator("#pe-name-es").fill(name);
  await dialog.locator("#pe-number").fill("999");
  await dialog.locator("#pe-cat").selectOption({ label: "Poke" });
  const photo = await sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 200, g: 60, b: 50 } } }).jpeg().toBuffer();
  await dialog.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "poke.jpg", mimeType: "image/jpeg", buffer: photo });
  await dialog.getByRole("button", { name: /Pescado/ }).click();
  await dialog.getByRole("button", { name: /Soja/ }).click();
  await dialog.getByRole("button", { name: /Granos de sésamo/ }).click();
  await expect(dialog).toContainText("3 declarados");
  await dialog.getByTestId("product-save").click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await expect(bo.page.getByTestId("product-row").filter({ hasText: name })).toBeVisible();

  // Kiosk: appears without reloading, with photo and the 3 allergens.
  await k.page.getByTestId("guest-search").fill(name);
  const card = k.page.getByTestId("product-card").filter({ hasText: name });
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(card).toHaveAttribute("data-number", "999");
  await expect(card.locator("img").first()).toBeVisible();
  await card.locator("img").first().click();
  const sheet = k.page.getByRole("dialog");
  for (const a of ["Pescado", "Soja", "Granos de sésamo"]) await expect(sheet.getByText(a).first()).toBeVisible();

  await Promise.all([k.ctx.close(), s.ctx.close(), bo.ctx.close()]);
  await freeTables("C4");
  await setClock(request, null);
});
