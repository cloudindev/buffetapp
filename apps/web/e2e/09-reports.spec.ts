/**
 * Spec §13, scenario 9: the reports reflect the session collected in scenario 7 (C4, 76,20 €),
 * including the per-staff report with the employee who opened the table (Laura).
 */
import { test, expect } from "@playwright/test";
import { SLUG, backofficeLogin, q, setClock, table } from "./helpers";

test("9 · los informes reflejan la sesión anterior, con el camarero que abrió la mesa", async ({ page, request }) => {
  const c4 = await table("C4");
  const [paid] = await q<{ id: string; opener: string }>(
    `SELECT s.id, st.name AS opener FROM "TableSession" s JOIN "StaffMember" st ON st.id = s."openedByStaffId"
     WHERE s."tableId" = $1 AND s.status = 'PAID' ORDER BY s."closedAt" DESC LIMIT 1`,
    [c4.id],
  );
  test.skip(!paid, "Needs the session collected by 03-service.spec.ts");
  expect(paid!.opener).toBe("Laura");

  // Same Saturday, later that night (the reports cannot look into the future).
  await setClock(request, "2026-12-05T22:30:00.000Z");
  try {
    await backofficeLogin(page);
    const day = "from=2026-12-05&to=2026-12-05";

    await page.goto(`/app/${SLUG}/reports?tab=sales&${day}`);
    await expect(page.getByTestId("report-revenue-total")).toHaveText(/76,20/);
    await expect(page.getByTestId("report-kpi-sessions")).toContainText("1");

    await page.goto(`/app/${SLUG}/reports?tab=staff&${day}`);
    const laura = page.getByTestId("report-staff-row").filter({ hasText: "Laura" });
    await expect(laura).toBeVisible();
    await expect(laura).toContainText("76,20");
    await laura.click();
    await expect(page.getByTestId("report-staff-name")).toContainText("Laura");
    await expect(page.locator(`[data-testid="report-staff-session"][data-session-id="${paid!.id}"]`)).toBeVisible();
    await expect(page.getByTestId("report-staff-sessions")).toContainText("C4");
  } finally {
    await setClock(request, null);
  }
});
