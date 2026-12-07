import { expect, test } from "@playwright/test";
import { E2E_URL } from "./env";
import { signInAs, signInAsNewUser } from "./helpers";

test("the light theme applies at once and is rendered by the server after a reload", async ({
  page,
}) => {
  await signInAsNewUser(page, "theme");
  await page.goto("/konto");
  const theme = page.getByRole("radiogroup", { name: "Design" });
  await theme.getByRole("radio", { name: "Hell" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByText("Gespeichert").first()).toBeVisible();

  // The first HTML from the server already carries the theme, so nothing flashes dark.
  const html = await (await page.request.get(`${E2E_URL}/uebersicht`)).text();
  expect(html).toMatch(/<html[^>]*data-theme="light"/);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(theme.getByRole("radio", { name: "Hell" })).toHaveAttribute("aria-checked", "true");

  // Arrow keys move through the choices.
  await theme.getByRole("radio", { name: "Hell" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(theme.getByRole("radio", { name: "Wie das Gerät" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
});

test("explanations open by keyboard, close with Esc and disappear when turned off", async ({
  page,
}) => {
  await signInAsNewUser(page, "help");
  await page.goto("/konto");
  const tip = page.getByRole("button", { name: "Was bedeutet Warnschwelle?" });
  await tip.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("note")).toContainText("Ab dieser Auslastung");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("note")).toHaveCount(0);
  await expect(tip).toBeFocused();

  await page.getByRole("switch", { name: "Erklärungen anzeigen" }).click();
  await expect(page.getByText("Gespeichert").first()).toBeVisible();
  await expect(tip).toHaveCount(0);
  await page.goto("/budgets");
  await expect(page.getByRole("button", { name: /^Was bedeutet/ })).toHaveCount(0);
});

test("deleting the account signs out and the login no longer works", async ({ page }) => {
  const { email, password } = await signInAsNewUser(page, "delete");
  await page.goto("/konto");
  const section = page.getByRole("region", { name: "Konto löschen" });
  await section.getByRole("button", { name: "Konto endgültig löschen" }).click();
  await expect(section.getByText("Bitte gib LÖSCHEN in Großbuchstaben ein.")).toBeVisible();

  await section.getByLabel("Gib zur Bestätigung LÖSCHEN ein").fill("LÖSCHEN");
  await section.getByLabel("Dein Passwort").fill("falsch-falsch-falsch");
  await section.getByRole("button", { name: "Konto endgültig löschen" }).click();
  await expect(section.getByText("Das Passwort stimmt nicht.")).toBeVisible();

  await section.getByLabel("Dein Passwort").fill(password);
  await section.getByRole("button", { name: "Konto endgültig löschen" }).click();
  await expect(page).toHaveURL(/\/anmelden\?geloescht/);
  await expect(page.getByText("Dein Konto wurde gelöscht.")).toBeVisible();

  const response = await page.request.post(`${E2E_URL}/api/auth/sign-in/email`, {
    headers: { origin: E2E_URL },
    data: { email, password },
  });
  expect(response.ok()).toBe(false);
});

test("the account page shows the demo profile", async ({ page }) => {
  await signInAs(page);
  await page.goto("/konto");
  await expect(page.getByRole("heading", { name: "Konto", level: 1 })).toBeVisible();
  await expect(page.getByLabel("E-Mail")).toHaveValue("demo@expenses.local");
  await expect(page.getByLabel("Budget-Warnschwelle")).toHaveValue("80");
});
