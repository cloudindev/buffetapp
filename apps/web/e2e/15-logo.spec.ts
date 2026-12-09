/**
 * Restaurant logo: shown top-left in the table tablet (kiosk) and in the diner's phone while ordering.
 */
import { test, expect } from "@playwright/test";
import { PIN, SATURDAY_21H, freeTables, newPage, openTable, pair, q, restaurantId, setClock, staffTablet, table, typePin } from "./helpers";

const LOGO = "/icons/icon-512.png";

test("15 · el logo del restaurante aparece arriba a la izquierda en la tablet y en el móvil", async ({ browser, request }) => {
  await setClock(request, SATURDAY_21H);
  await freeTables("C4");
  const rid = await restaurantId();
  await q(`UPDATE "Restaurant" SET "logoUrl" = $1 WHERE id = $2`, [LOGO, rid]);
  try {
    const k = await newPage(browser);
    await pair(k.page, "KIOSC4", /\/kiosk/);
    const s = await staffTablet(browser, PIN.laura);
    const { pin } = await openTable(s.page, "C4");
    await expect(k.page.getByTestId("guest-table")).toContainText("C4", { timeout: 20_000 });
    const kioskLogo = k.page.locator("header").getByTestId("kiosk-logo-img");
    await expect(kioskLogo).toHaveAttribute("src", LOGO);
    const kb = (await kioskLogo.boundingBox())!;
    expect(kb.x).toBeLessThan(40);
    expect(kb.y).toBeLessThan(40);

    const m = await newPage(browser, { mobile: true });
    await m.page.goto(`/t/${(await table("C4")).qrToken}`);
    await typePin(m.page, pin);
    await m.page.waitForURL(/\/s\//);
    const phoneLogo = m.page.locator("header").getByTestId("guest-logo");
    await expect(phoneLogo).toHaveAttribute("src", LOGO);
    const pb = (await phoneLogo.boundingBox())!;
    expect(pb.x).toBeLessThan(40);
    expect(pb.y).toBeLessThan(40);
    if (process.env.E2E_SHOTS) {
      await k.page.screenshot({ path: `${process.env.E2E_SHOTS}/logo-kiosk.png` });
      await m.page.screenshot({ path: `${process.env.E2E_SHOTS}/logo-phone.png` });
    }
    await Promise.all([k.ctx.close(), s.ctx.close(), m.ctx.close()]);
  } finally {
    await q(`UPDATE "Restaurant" SET "logoUrl" = NULL WHERE id = $1`, [rid]);
    await freeTables("C4");
    await setClock(request, null);
  }
});
