import { expect, test } from "@playwright/test";
import { E2E_URL } from "./env";
import { isPhone, signInAs, signInAsNewUser } from "./helpers";
import { linkFromMail } from "./mailpit";

/** User stories without a test of their own elsewhere (step 21, ABNAHME.md). */

test("US-03: the navigation reaches every page and marks the current one", async ({
  page,
}, testInfo) => {
  await signInAs(page);
  await page.goto("/uebersicht");
  const nav = page.getByRole("navigation", { name: "Hauptnavigation" }).locator("visible=true");
  const targets = isPhone(testInfo)
    ? [
        ["Buchungen", "/buchungen"],
        ["Prognose", "/prognose"],
        ["Konto", "/konto"],
        ["Übersicht", "/uebersicht"],
      ]
    : [
        ["Buchungen", "/buchungen"],
        ["Erfassen & Belege", "/erfassen"],
        ["Budgets", "/budgets"],
        ["Auswertung", "/auswertung"],
        ["Prognose", "/prognose"],
        ["Sparziele", "/sparziele"],
        ["Konto", "/konto"],
        ["Übersicht", "/uebersicht"],
      ];
  for (const [label, path] of targets) {
    await nav.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(nav.getByRole("link", { name: label, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});

test("US-02: notes on the account are saved and come back after a reload", async ({ page }) => {
  await signInAsNewUser(page, "notes");
  await page.goto("/konto");
  const notes = page.getByLabel("Notizen zum Konto, nur für dich sichtbar");
  await notes.fill("Gehalt kommt am 28.");
  await page.getByRole("button", { name: "Änderungen speichern" }).click();
  await expect(page.getByText("Profil gespeichert")).toBeVisible();
  await page.reload();
  await expect(notes).toHaveValue("Gehalt kommt am 28.");
});

test("US-22: sign out, reset the password by mail and sign in with the new one", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const { email } = await signInAsNewUser(page, "reset");
  await page.goto("/konto");
  await page.getByRole("main").getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL(/\/anmelden/);

  await page.goto("/passwort-vergessen");
  await page.getByLabel("E-Mail").fill(email);
  await page.getByRole("button", { name: "Link schicken" }).click();
  await expect(page.getByText("Wenn es ein Konto mit dieser Adresse gibt")).toBeVisible();

  // The newest mail to the address is the reset mail, not the confirmation.
  await expect.poll(async () => linkFromMail(email)).toMatch(/reset|zuruecksetzen/);
  await page.goto(await linkFromMail(email));
  await page.getByLabel("Neues Passwort").fill("Neues-Passwort-2026");
  await page.getByLabel("Passwort wiederholen").fill("Neues-Passwort-2026");
  await page.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(page.getByText("Dein Passwort ist geändert.")).toBeVisible();

  await page.getByLabel("E-Mail").fill(email);
  await page.getByLabel("Passwort", { exact: true }).fill("Neues-Passwort-2026");
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page).toHaveURL(/\/uebersicht/);
});

test("warnings of the month show on the overview and lead to their page", async ({ page }) => {
  await signInAs(page);
  const response = await page.request.get(`${E2E_URL}/api/dashboard?month=2026-10`);
  const { alerts } = (await response.json()) as { alerts: { kind: string }[] };
  expect(alerts.length).toBeGreaterThan(0);
  await page.goto("/uebersicht");
  const hints = page.getByRole("region", { name: "Hinweise" }).locator("visible=true");
  await expect(hints.getByRole("listitem")).toHaveCount(alerts.length);
  await hints.getByRole("link").first().click();
  await expect(page).toHaveURL(alerts[0]!.kind === "ANOMALY" ? /\/buchungen/ : /\/budgets/);
});
