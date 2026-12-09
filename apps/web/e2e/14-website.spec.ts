/**
 * Public website in Spanish (default), English and Chinese. The choice is the same cookie as the
 * panel's, so the login page follows the language picked on the website.
 */
import { test, expect } from "@playwright/test";

test("14 · la web pública cambia a inglés y chino y el login sigue el idioma elegido", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Todo lo que pasa en un buffet, en una sola app" })).toBeVisible();

  await page.locator("header").getByTestId("admin-locale-en").click();
  await expect(page.getByRole("heading", { level: 2, name: "Everything that happens in a buffet, in one app" })).toBeVisible();
  await expect(page.getByTestId("pricing-plan")).toContainText("Unlimited tables");
  await expect(page).toHaveTitle(/Round-based ordering/);
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

  await page.goto("/");
  await page.locator("header").getByTestId("admin-locale-zh").click();
  await expect(page.getByRole("heading", { level: 2, name: "自助餐厅的一切，尽在一个应用" })).toBeVisible();
  await page.goto("/legal/privacidad");
  await expect(page.getByRole("heading", { level: 1, name: "隐私政策" })).toBeVisible();
  await expect(page.getByText("具有法律效力的是西班牙语版本")).toBeVisible();

  await page.locator("header").getByTestId("admin-locale-es").click();
  await expect(page.getByRole("heading", { level: 1, name: "Política de privacidad" })).toBeVisible();
});

test("14b · en el móvil el idioma de la web se cambia desde la cabecera", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto("/");
  const menu = page.locator("header").getByTestId("admin-locale-menu");
  await expect(menu).toBeVisible();
  await expect(menu).toContainText("ES");
  await menu.click();
  await page.getByRole("menuitem", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Everything that happens in a buffet, in one app" })).toBeVisible();
  await expect(menu).toContainText("EN");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/web-mobile-en.png` });
  await ctx.close();
});
