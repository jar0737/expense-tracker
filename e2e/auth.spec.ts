import { expect, test } from "@playwright/test";
import { linkFromMail } from "./mailpit";

test("register, confirm by mail and sign in", async ({ page }, testInfo) => {
  const email = `e2e-${testInfo.project.name}-${Date.now()}@example.com`;
  const password = "Sicheres-Passwort-1";

  await page.goto("/registrieren");
  await page.getByLabel("Vorname").fill("Mira");
  await page.getByLabel("E-Mail").fill(email);
  await page.getByLabel("Passwort", { exact: true }).fill(password);
  await page.getByLabel("Passwort wiederholen").fill(password);
  await page.getByLabel(/Ich akzeptiere/).check();
  await page.getByRole("button", { name: "Konto erstellen" }).click();

  await expect(page).toHaveURL(/\/email-bestaetigen/);
  await expect(page.getByText(email)).toBeVisible();

  // The link of the mail confirms the address and leads back to the login.
  await page.goto(await linkFromMail(email));
  await expect(page).toHaveURL(/\/anmelden\?bestaetigt/);
  await expect(page.getByText("Deine E-Mail-Adresse ist bestätigt.")).toBeVisible();

  await page.getByLabel("E-Mail").fill(email);
  await page.getByLabel("Passwort", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page).toHaveURL(/\/uebersicht/);
  await expect(page.getByRole("heading", { name: "Übersicht", level: 1 })).toBeVisible();
});

test("shows a wrong password at the form, in German", async ({ page }) => {
  await page.goto("/anmelden");
  await page.getByLabel("E-Mail").fill("demo@expenses.local");
  await page.getByLabel("Passwort", { exact: true }).fill("Falsches-Passwort-1");
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.getByText("E-Mail-Adresse oder Passwort stimmt nicht.")).toBeVisible();
});

test("names every missing field before sending anything", async ({ page }) => {
  await page.goto("/registrieren");
  await page.getByRole("button", { name: "Konto erstellen" }).click();
  await expect(page.getByText("Bitte gib deinen Vornamen ein.")).toBeVisible();
  await expect(page.getByText("Bitte gib eine gültige E-Mail-Adresse ein.")).toBeVisible();
  await expect(page.getByLabel("Vorname")).toHaveAttribute("aria-invalid", "true");
});

test("sends visitors without session from the app to the login and back", async ({ page }) => {
  await page.goto("/budgets");
  await expect(page).toHaveURL(/\/anmelden\?weiter=%2Fbudgets/);
  await page.getByLabel("E-Mail").fill("demo@expenses.local");
  await page.getByLabel("Passwort", { exact: true }).fill("Demo-Passwort-2026");
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page).toHaveURL(/\/budgets$/);
});

test("runs no animations when the system asks for reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/anmelden");
  const durations = await page.evaluate(() =>
    [...document.querySelectorAll(".auth-rise, .auth-wipe")].map(
      (element) => parseFloat(getComputedStyle(element).animationDuration) * 1000,
    ),
  );
  expect(durations.length).toBeGreaterThan(0);
  for (const duration of durations) expect(duration).toBeLessThan(1);
});

test("signs in with the keyboard alone", async ({ page }) => {
  await page.goto("/anmelden");
  await page.getByLabel("E-Mail").focus();
  await page.keyboard.type("demo@expenses.local");
  await page.keyboard.press("Tab");
  // „Passwort vergessen?“ sits next to the label, after the e-mail field in the reading order.
  await expect(page.getByRole("link", { name: "Passwort vergessen?" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Passwort", { exact: true })).toBeFocused();
  await page.keyboard.type("Demo-Passwort-2026");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/uebersicht/);
});
