import { expect, type Page, type TestInfo } from "@playwright/test";
import { Client } from "pg";
import { E2E_DATABASE_URL, E2E_URL } from "./env";
import { linkFromMail } from "./mailpit";

export const DEMO = { email: "demo@expenses.local", password: "Demo-Passwort-2026" };

/**
 * All tests come from one address, so the per-address limits of sign-up and sign-in would stop
 * a full run. The counters of the e2e database are cleared before each sign-in; the limits
 * themselves are tested in tests/app/api.
 */
async function clearRateLimits() {
  const client = new Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  await client.query('DELETE FROM "RateLimit"');
  await client.end();
}

/** Signs in through the API; the browser context keeps the session cookie. */
export async function signInAs(page: Page, email = DEMO.email, password = DEMO.password) {
  await clearRateLimits();
  const response = await page.request.post(`${E2E_URL}/api/auth/sign-in/email`, {
    headers: { origin: E2E_URL },
    data: { email, password },
  });
  expect(response.ok(), `Anmeldung als ${email}: ${response.status()}`).toBe(true);
}

/** A new, confirmed and signed-in user without any bookings. */
export async function signInAsNewUser(page: Page, label: string) {
  const email = `e2e-${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const password = "Sicheres-Passwort-1";
  await clearRateLimits();
  const response = await page.request.post(`${E2E_URL}/api/auth/sign-up/email`, {
    headers: { origin: E2E_URL },
    data: { name: "Neu", email, password, callbackURL: "/anmelden?bestaetigt" },
  });
  expect(response.ok(), `Registrierung: ${response.status()}`).toBe(true);
  await page.goto(await linkFromMail(email));
  await signInAs(page, email, password);
  return { email, password };
}

/** Phone projects (Pixel, iPhone) show the compact layout; all others the desktop one. */
export function isPhone(testInfo: TestInfo) {
  return Boolean(testInfo.project.use.isMobile);
}

/**
 * Tests that change the demo data, or only need one run, run in the first desktop project.
 * Every other project starts from the data they leave behind.
 */
export function isFirstDesktop(testInfo: TestInfo) {
  return testInfo.project.name === "chromium";
}

/** Waits until React has taken over an element; WebKit hydrates later than the other browsers. */
export async function waitForHydration(page: Page, selector = "main") {
  await expect
    .poll(() =>
      page
        .locator(selector)
        .first()
        .evaluate((element) => Object.keys(element).some((key) => key.startsWith("__react"))),
    )
    .toBe(true);
}
