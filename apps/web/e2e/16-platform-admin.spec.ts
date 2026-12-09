/**
 * Platform admin (/admin): hidden from regular users; lists organizations; extends a trial;
 * suspending an organization blocks its panel and paired devices until it is reactivated.
 */
import { test, expect } from "@playwright/test";
import { DEMO, SLUG, backofficeLogin, newPage, pair, q } from "./helpers";

test("16 · área /admin: oculta a usuarios normales, amplía la prueba y suspende/reactiva una cuenta", async ({ browser }) => {
  const [org] = await q<{ id: string; trialEndsAt: Date | null; subscriptionStatus: string }>(
    `SELECT o.id, o."trialEndsAt", o."subscriptionStatus" FROM "Organization" o JOIN "Restaurant" r ON r."organizationId" = o.id WHERE r.slug = $1`,
    [SLUG],
  );
  const kiosk = await newPage(browser);
  const { ctx, page } = await newPage(browser);
  try {
    // A regular owner doesn't even see that /admin exists.
    await backofficeLogin(page);
    const res = await page.goto("/admin");
    expect(res?.status()).toBe(404);

    await q(`UPDATE "user" SET "platformAdmin" = true WHERE email = $1`, [DEMO.email]);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Plataforma" })).toBeVisible();
    await page.getByTestId("admin-search").fill("perla");
    await page.getByTestId("admin-search").press("Enter");
    await expect(page.getByTestId("admin-org-row")).toHaveCount(1);
    await page.getByTestId("admin-org-row").getByRole("link", { name: "Perla Sushi" }).click();
    await expect(page.getByTestId("admin-org-name")).toHaveText("Perla Sushi");

    // Trial +14 days → logged in the support history.
    await page.getByTestId("extend-trial-14").click();
    await expect(page.getByText(/Prueba ampliada hasta el/)).toBeVisible();
    await expect(page.getByTestId("admin-history")).toContainText("BuffetApp amplió la prueba");

    // Suspend: the panel goes to /suspended and the paired kiosk says the service is suspended.
    await pair(kiosk.page, "KIOSC4", /\/kiosk/);
    await page.getByTestId("suspend-org").click();
    await page.getByTestId("suspend-reason").fill("Prueba e2e de suspensión");
    await page.getByTestId("suspend-confirm").click();
    await expect(page.getByTestId("admin-suspended-banner")).toContainText("Prueba e2e de suspensión");
    await page.goto(`/app/${SLUG}/dashboard`);
    await expect(page).toHaveURL(/\/suspended/);
    await expect(page.getByTestId("suspended-page")).toContainText("Prueba e2e de suspensión");
    await kiosk.page.reload();
    await expect(kiosk.page.getByTestId("device-suspended")).toBeVisible();

    // Reactivate: everything works again without re-pairing.
    await page.goto(`/admin/orgs/${org.id}`);
    await page.getByTestId("reactivate-org").click();
    await expect(page.getByTestId("admin-suspended-banner")).toHaveCount(0);
    await expect(page.getByTestId("admin-history")).toContainText("BuffetApp reactivó la cuenta");
    await page.goto(`/app/${SLUG}/dashboard`);
    await expect(page).toHaveURL(new RegExp(`/app/${SLUG}/dashboard`));
    await kiosk.page.reload();
    await expect(kiosk.page.getByTestId("kiosk-waiting")).toBeVisible();
  } finally {
    await q(`UPDATE "user" SET "platformAdmin" = false WHERE email = $1`, [DEMO.email]);
    await q(`UPDATE "Organization" SET "suspendedAt" = NULL, "suspendedReason" = NULL, "trialEndsAt" = $2, "subscriptionStatus" = $3 WHERE id = $1`, [org.id, org.trialEndsAt, org.subscriptionStatus]);
    await Promise.all([ctx.close(), kiosk.ctx.close()]);
  }
});
