import { expect, test } from "@playwright/test";
import { signInAs, signInAsNewUser } from "./helpers";

// The e2e server runs on 12 October 2026, the seed month of the mockup.

test("shows the figures of the mockup for October", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Desktop layout");
  await signInAs(page);
  await page.goto("/uebersicht");
  await expect(page.getByRole("heading", { name: "Oktober 2026", level: 1 })).toBeVisible();
  const course = page.getByRole("region", { name: "Monatsverlauf" });
  // The figure is there twice: shown while counting and once for screen readers.
  await expect(course).toContainText("Noch 331,53 €");
  await expect(course).toContainText("331,53 € bis zum Budget.");
  await expect(course).toContainText("2.236 €");
  await expect(
    page.getByRole("img", { name: /Freizeit: 116 Prozent des Budgets/ }).first(),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Hinweise" })).toContainText(
    "Freizeit überschritten",
  );
});

test("shows the day value in the chart with the arrow keys", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Desktop layout");
  await signInAs(page);
  await page.goto("/uebersicht");
  await page
    .getByRole("group", { name: /Tageswerte im Oktober/ })
    .first()
    .focus();
  await page.keyboard.press("Home");
  await expect(page.getByText("1. Oktober: 1.088,98 €")).toBeAttached();
});

test("switches to the month before and back", async ({ page }) => {
  await signInAs(page);
  await page.goto("/uebersicht");
  await page.getByRole("button", { name: "Vorheriger Monat" }).click();
  await expect(page).toHaveURL(/monat=2026-09/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("September");
  await expect(page.getByRole("button", { name: "Nächster Monat" })).toBeEnabled();
  await page.getByRole("button", { name: "Nächster Monat" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Oktober");
  await expect(page.getByRole("button", { name: "Nächster Monat" })).toBeDisabled();
});

test("invites a new user to the first booking", async ({ page }) => {
  await signInAsNewUser(page, "overview");
  await page.goto("/uebersicht");
  await expect(page.getByText("Noch keine Buchungen in diesem Monat.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Erste Buchung erfassen" })).toHaveAttribute(
    "href",
    "/erfassen",
  );
});

test("shows the compact view on the phone", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Phone layout");
  await signInAs(page);
  await page.goto("/uebersicht");
  await expect(page.getByRole("heading", { name: "Oktober", level: 1 })).toBeVisible();
  await expect(page.getByText("Noch bis zum Budget")).toBeVisible();
  await expect(page.getByRole("link", { name: /Freizeit .* über Budget/ })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
