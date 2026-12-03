/**
 * Spec §13, scenario 11: the ADMIN creates a waiter with a PIN; the waiter logs into the tablet
 * with it and opens a table; their name is on the printed kitchen ticket and in the session timeline.
 */
import { test, expect } from "@playwright/test";
import { SATURDAY_21H, SLUG, addByNumber, backofficeLogin, freeTables, newPage, openTable, q, resetLimits, sendRound, setClock, staffTablet, table, typePin } from "./helpers";

test("11 · alta de camarero con PIN → abre mesa → su nombre en el ticket y en la línea de tiempo", async ({ browser, request }) => {
  await setClock(request, SATURDAY_21H);
  await resetLimits(request);
  await freeTables("C8");
  const name = `Lucía ${String(Date.now()).slice(-4)}`;
  const pin = String(100000 + Math.floor(Math.random() * 899999));

  // ADMIN: new waiter with a typed PIN.
  const bo = await newPage(browser);
  await backofficeLogin(bo.page);
  await bo.page.goto(`/app/${SLUG}/staff`);
  await bo.page.getByRole("button", { name: "Nuevo empleado" }).first().click();
  const dialog = bo.page.getByRole("dialog");
  await dialog.locator("#st-name").fill(name);
  await dialog.getByRole("tab", { name: "Escribirlo" }).click();
  await dialog.locator("#st-pin").fill(pin);
  await dialog.getByRole("button", { name: "Dar de alta" }).click();
  if (await bo.page.getByRole("button", { name: "Hecho" }).isVisible().catch(() => false)) await bo.page.getByRole("button", { name: "Hecho" }).click();
  await expect(bo.page.getByTestId(`staff-${name}`)).toBeVisible();

  // The waiter logs in on the tablet with that PIN and opens C8.
  const s = await staffTablet(browser, pin);
  await expect(s.page.getByText(name).first()).toBeVisible();
  const { pin: tablePin } = await openTable(s.page, "C8", { adults: 2 });

  // A round from a phone → kitchen ticket says who opened the table.
  const m = await newPage(browser, { mobile: true });
  await m.page.goto(`/t/${(await table("C8")).qrToken}`);
  await typePin(m.page, tablePin);
  await m.page.waitForURL(/\/s\//);
  await addByNumber(m.page, 1, 2);
  await sendRound(m.page);

  const sessionId = m.page.url().split("/s/")[1]!.split(/[?#]/)[0]!;
  await expect
    .poll(async () => (await q<{ text: string }>(`SELECT payload->>'text' AS text FROM "PrintJob" WHERE "sessionId" = $1 AND "docType" = 'KITCHEN_TICKET'`, [sessionId])).map((j) => j.text).join("\n"))
    .toContain(`Abrió: ${name}`);
  const [opened] = await q<{ name: string }>(`SELECT st.name FROM "TableSession" s JOIN "StaffMember" st ON st.id = s."openedByStaffId" WHERE s.id = $1`, [sessionId]);
  expect(opened?.name).toBe(name);

  // Session timeline in the backoffice.
  await bo.page.goto(`/app/${SLUG}/floor/session/${sessionId}`);
  const timeline = bo.page.getByTestId("session-timeline");
  await expect(timeline).toBeVisible();
  await expect(timeline.getByTestId("timeline-entry").filter({ hasText: name }).first()).toBeVisible();

  await Promise.all([bo.ctx.close(), s.ctx.close(), m.ctx.close()]);
  await freeTables("C8");
  await setClock(request, null);
});
