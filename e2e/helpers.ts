import { expect, type Page } from "@playwright/test";
import { E2E_URL } from "./env";
import { linkFromMail } from "./mailpit";

export const DEMO = { email: "demo@expenses.local", password: "Demo-Passwort-2026" };

/** Signs in through the API; the browser context keeps the session cookie. */
export async function signInAs(page: Page, email = DEMO.email, password = DEMO.password) {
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
  const response = await page.request.post(`${E2E_URL}/api/auth/sign-up/email`, {
    headers: { origin: E2E_URL },
    data: { name: "Neu", email, password, callbackURL: "/anmelden?bestaetigt" },
  });
  expect(response.ok(), `Registrierung: ${response.status()}`).toBe(true);
  await page.goto(await linkFromMail(email));
  await signInAs(page, email, password);
  return { email, password };
}
