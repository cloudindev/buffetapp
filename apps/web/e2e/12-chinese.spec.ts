/**
 * Chinese (zh): a diner whose phone is in Chinese gets the join screen, server errors, the menu
 * and the cart in Simplified Chinese (UI messages + seed catalog translations).
 */
import { test, expect } from "@playwright/test";
import { PIN, SATURDAY_21H, addByNumber, alerts, cartPanel, freeTables, newPage, openTable, resetLimits, setClock, staffTablet, table, typePin } from "./helpers";

test("12 · un comensal con el móvil en chino ve la mesa, los errores y la carta en chino", async ({ browser, request }) => {
  await setClock(request, SATURDAY_21H);
  await resetLimits(request);
  await freeTables("T2");

  const s = await staffTablet(browser, PIN.marcos);
  const { pin } = await openTable(s.page, "T2", { adults: 2 });

  const zh = await newPage(browser, { mobile: true, locale: "zh-CN" });
  await zh.page.goto(`/t/${(await table("T2")).qrToken}`);
  await expect(zh.page.getByText("输入餐桌 PIN 码")).toBeVisible();

  // Server-side error, translated by code + params.
  await typePin(zh.page, pin === "0000" ? "1111" : "0000");
  await expect(alerts(zh.page)).toContainText("PIN 码错误，还剩 4 次机会");

  await typePin(zh.page, pin);
  await zh.page.waitForURL(/\/s\//);
  await expect(zh.page.getByTestId("guest-table")).toContainText("T2");
  await expect(zh.page.getByRole("button", { name: "呼叫服务员" })).toBeVisible();

  // Catalog in Chinese: #1 Edamame → 毛豆.
  await addByNumber(zh.page, 1, 2);
  const cart = await cartPanel(zh.page);
  await expect(cart).toContainText("毛豆");
  await expect(cart.getByTestId("send-round")).toContainText("提交第 1 轮");

  await Promise.all([s.ctx.close(), zh.ctx.close()]);
  await freeTables("T2");
  await resetLimits(request);
  await setClock(request, null);
});
