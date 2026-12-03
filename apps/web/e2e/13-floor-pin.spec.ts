/**
 * Floor plan: the manager sees the join PIN of an open table in the backoffice (same PIN as the
 * waiter tablet), and a fresh one once it has rotated.
 */
import { test, expect } from "@playwright/test";
import { PIN, SATURDAY_21H, advanceClock, backofficeLogin, freeTables, newPage, openTable, resetLimits, setClock, staffTablet } from "./helpers";

test("13 · el plano de sala muestra el PIN de la mesa abierta y lo renueva al rotar", async ({ browser, request }) => {
  await setClock(request, SATURDAY_21H);
  await resetLimits(request);
  await freeTables("C3", "C5");

  const s = await staffTablet(browser, PIN.laura);
  const { pin } = await openTable(s.page, "C3", { adults: 2 });

  const bo = await newPage(browser);
  await backofficeLogin(bo.page);
  await bo.page.goto("/app/perla-sushi/floor");
  await bo.page.getByTestId("floor-table-C3").click();
  const panel = bo.page.getByTestId("floor-live-panel");
  await expect(panel.getByTestId("floor-pin")).toHaveText(pin);
  await expect(panel.getByTestId("floor-table-pin")).toContainText("Cambia en");

  // A free table has no PIN block.
  await bo.page.getByTestId("floor-table-C5").click();
  await expect(panel).toContainText("Mesa libre");
  await expect(panel.getByTestId("floor-table-pin")).toHaveCount(0);

  // Past the rotation window: back on C3 the panel shows (and issues) a new PIN.
  await advanceClock(request, 11);
  await bo.page.getByTestId("floor-table-C3").click();
  await expect(panel.getByTestId("floor-pin")).toHaveText(/^\d{4}$/);
  await expect(panel.getByTestId("floor-pin")).not.toHaveText(pin);

  await Promise.all([s.ctx.close(), bo.ctx.close()]);
  await freeTables("C3");
  await resetLimits(request);
  await setClock(request, null);
});
