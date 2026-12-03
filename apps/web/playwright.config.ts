import { defineConfig, devices } from "@playwright/test";
import { BASE_URL, E2E_PORT, serverEnv } from "./e2e/env";

/**
 * Spec §13 scenarios. They share one seeded database and a controllable server clock, so they
 * run serially (workers: 1) in file order.
 *   pnpm test:e2e                    builds into .next-e2e and serves it on :3200
 *   E2E_SKIP_BUILD=1 pnpm test:e2e   reuses the last E2E build
 *   E2E_BASE_URL=… pnpm test:e2e     runs against a server you started yourself
 */
const external = !!process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: BASE_URL,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } } }],
  webServer: external
    ? undefined
    : {
        command: process.env.E2E_SKIP_BUILD
          ? `pnpm next start --port ${E2E_PORT}`
          : `pnpm next build && pnpm next start --port ${E2E_PORT}`,
        // Static file: the database is created and seeded by global-setup, which runs after this.
        url: `${BASE_URL}/icons/icon.svg`,
        env: serverEnv,
        timeout: 600_000,
        reuseExistingServer: !process.env.CI,
        stdout: "ignore",
        stderr: "pipe",
      },
});
