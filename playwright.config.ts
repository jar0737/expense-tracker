import { defineConfig, devices } from "@playwright/test";
import { E2E_PORT, E2E_SERVER_ENV, E2E_URL } from "./e2e/env";

/** pnpm e2e: end-to-end tests in the browser, against their own database with the seed data. */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 60_000,
  use: {
    baseURL: E2E_URL,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    colorScheme: "dark",
    trace: "retain-on-failure",
  },
  // Target browsers (step 21). Tests that change the demo data run once, in "chromium"
  // (isFirstDesktop); the projects below start from the data it leaves behind.
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 900 } },
    },
    { name: "pixel", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
    { name: "iphone", use: { ...devices["iPhone 15"], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: `pnpm exec next dev --port ${E2E_PORT}`,
    // Started before the global setup has created database and bucket: a page that needs neither.
    url: `${E2E_URL}/dev/komponenten`,
    env: E2E_SERVER_ENV,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
