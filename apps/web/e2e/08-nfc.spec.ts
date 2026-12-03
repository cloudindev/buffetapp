/**
 * Spec §13, scenario 8 (NFC half): a SUN tap joins without PIN; replaying the same URL
 * (same read counter) is rejected, a forged CMAC too.
 */
import { test, expect } from "@playwright/test";
import { PIN, SATURDAY_21H, SLUG, setClock, freeTables, newPage, openTable, provisionSunTag, resetLimits, staffTablet, sunParams } from "./helpers";

test("8b · una URL NFC SUN reutilizada (mismo contador) es rechazada", async ({ browser, request }) => {
  await setClock(request, SATURDAY_21H);
  await resetLimits(request);
  await freeTables("T1");
  const tag = await provisionSunTag("T1");

  const s = await staffTablet(browser, PIN.marcos);
  await openTable(s.page, "T1", { adults: 2 });

  const url = `/n/${SLUG}?${sunParams(tag.keys, tag.uid, 1)}`;

  // First tap: straight into the table, no PIN.
  const a = await newPage(browser, { mobile: true });
  await a.page.goto(url);
  await a.page.waitForURL(/\/s\//);
  await expect(a.page.getByTestId("guest-table")).toContainText("T1");

  // Same URL again (copied / shared link): replay.
  const b = await newPage(browser, { mobile: true });
  await b.page.goto(url);
  await expect(b.page.getByTestId("nfc-error")).toHaveAttribute("data-reason", "REPLAY");
  await expect(b.page.getByTestId("guest-table")).toHaveCount(0);

  // A lower counter is a replay too; a tampered CMAC is rejected.
  await b.page.goto(`/n/${SLUG}?${sunParams(tag.keys, tag.uid, 1).replace(/cmac=(.)/, (_, c: string) => `cmac=${c === "0" ? "1" : "0"}`)}`);
  await expect(b.page.getByTestId("nfc-error")).toHaveAttribute("data-reason", /REPLAY|BAD_CMAC/);
  await b.page.goto(`/n/${SLUG}?${sunParams({ ...tag.keys, fileKey: "00".repeat(16) }, tag.uid, 7)}`);
  await expect(b.page.getByTestId("nfc-error")).toHaveAttribute("data-reason", "BAD_CMAC");

  // The next real tap (counter 2) works.
  await b.page.goto(`/n/${SLUG}?${sunParams(tag.keys, tag.uid, 2)}`);
  await b.page.waitForURL(/\/s\//);
  await expect(b.page.getByTestId("guest-table")).toContainText("T1");

  await Promise.all([s.ctx.close(), a.ctx.close(), b.ctx.close()]);
  await freeTables("T1");
  await setClock(request, null);
});
