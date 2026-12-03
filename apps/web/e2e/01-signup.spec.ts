/**
 * Spec §13, scenario 1: sign up → create a restaurant → bulk-create tables C1–C10 → QR PDF.
 */
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { q } from "./helpers";

test("1 · alta de cuenta → restaurante → mesas C1–C10 → PDF de QR", async ({ page }) => {
  const stamp = Date.now().toString(36);
  const email = `e2e-${stamp}@example.com`;

  await page.goto("/signup");
  await page.getByLabel("Tu nombre").fill("Prueba E2E");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill("E2e-Passw0rd!");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.waitForURL(/\/onboarding/);

  await page.getByLabel("Nombre de la empresa u organización").fill(`Grupo E2E ${stamp}`);
  await page.getByLabel("Nombre del restaurante").fill(`Sushi E2E ${stamp}`);
  await page.getByLabel("Dirección").fill("Calle Mayor 1, Madrid");
  await page.getByRole("switch", { name: "Importar plantilla demo" }).click(); // empty menu: faster
  await page.getByRole("button", { name: "Crear restaurante" }).click();
  await page.waitForURL(/\/app\/[^/]+\/dashboard/);
  const slug = new URL(page.url()).pathname.split("/")[2]!;

  // Bulk tables C1–C10.
  await page.goto(`/app/${slug}/tables`);
  await page.getByRole("button", { name: "Alta masiva" }).first().click();
  const bulk = page.getByRole("dialog");
  await bulk.getByLabel("Prefijo").fill("C");
  await bulk.getByLabel("Desde").fill("1");
  await bulk.getByLabel("Hasta").fill("10");
  await expect(bulk).toContainText("Se crearán 10 mesas: C1 … C10");
  await bulk.getByRole("button", { name: "Crear 10 mesas" }).click();
  await expect(bulk).toBeHidden();
  await expect(page.getByText("C10", { exact: true }).first()).toBeVisible();

  const tables = await q<{ code: string; qrToken: string }>(
    `SELECT t.code, t."qrToken" FROM "Table" t JOIN "Restaurant" r ON r.id = t."restaurantId" WHERE r.slug = $1 ORDER BY t.number`,
    [slug],
  );
  expect(tables.map((t) => t.code)).toEqual(["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", "C10"]);
  expect(new Set(tables.map((t) => t.qrToken)).size).toBe(10);

  // QR PDF download.
  await page.getByRole("button", { name: /PDF de QR/ }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("pdf-a4").click()]);
  const file = await download.path();
  const pdf = readFileSync(file);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.length).toBeGreaterThan(5_000);
});
