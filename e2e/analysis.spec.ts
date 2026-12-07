import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("switching from 6 to 12 months keeps the columns and adds new ones", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Desktop chart");
  await signInAs(page);
  await page.goto("/auswertung");
  await expect(page.getByText("Mai 2026 bis Oktober 2026")).toBeVisible();
  const columns = page.locator('[aria-label^="Säulendiagramm der monatlichen Ausgaben"] svg rect');
  await expect(columns).toHaveCount(7); // 6 columns and the area above the budget

  // The October column is marked; it must be the same element after the switch, not a new one.
  await columns.last().evaluate((element) => element.setAttribute("data-mark", "oktober"));
  await page.getByRole("radio", { name: "12 Monate" }).click();
  await expect(page).toHaveURL(/zeitraum=12/);
  await expect(page.getByText("November 2025 bis Oktober 2026")).toBeVisible();
  await expect.poll(() => columns.count()).toBeGreaterThan(7);
  await expect(page.locator('rect[data-mark="oktober"]')).toHaveCount(1);

  // 24 months reach back before the first booking.
  await page.getByRole("radio", { name: "24 Monate" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Für 24 Monate fehlen noch Daten" }),
  ).toBeVisible();
});

test("every chart of the analysis opens as a table", async ({ page }) => {
  await signInAs(page);
  await page.goto("/auswertung");
  await expect(page.getByText("Unter der Woche gibst du")).toBeVisible();
  const toggles = page.getByText("Als Tabelle anzeigen");
  await expect(toggles).toHaveCount(4);
  for (let index = 0; index < 4; index++) await toggles.nth(index).click();
  const tables = page.locator("figure table");
  await expect(tables).toHaveCount(4);
  for (let index = 0; index < 4; index++) {
    await expect(tables.nth(index).locator("caption")).not.toBeEmpty();
  }
});

test("the forecast switches its horizon and always shows the disclaimer", async ({ page }) => {
  await signInAs(page);
  await page.goto("/prognose");
  await expect(page.getByRole("heading", { name: "Notgroschen bis Oktober 2027" })).toBeVisible();
  await expect(page.getByText("keine Finanzberatung")).toBeVisible();
  // Not reached within the 12 months (SPEC 3.5), so late as in the mockup.
  await expect(page.getByText("Verzögert").first()).toBeVisible();
  await expect(page.getByText("Ende Oktober 2027 voraussichtlich").first()).toBeVisible();
  await page.getByRole("radio", { name: "6 Monate" }).click();
  await expect(page).toHaveURL(/monate=6/);
  await expect(page.getByRole("heading", { name: "Notgroschen bis April 2027" })).toBeVisible();
  await expect(page.getByText("Ende April 2027 voraussichtlich").first()).toBeVisible();
  await expect(page.getByText("keine Finanzberatung")).toBeVisible();
  await page.getByLabel("Sparziel wählen").selectOption({ label: "Urlaub Portugal" });
  await expect(page.getByRole("heading", { name: "Urlaub Portugal bis April 2027" })).toBeVisible();
});

test("exports a CSV from the bookings that Excel reads", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "One export per run is enough");
  await signInAs(page);
  await page.goto("/buchungen");
  await page.getByRole("button", { name: "Exportieren" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Buchungen").check();
  await dialog.getByText("CSV für Excel").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Herunterladen" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const bytes = await readFile((await download.path())!);
  // Excel needs the byte order mark for UTF-8 and reads semicolons as columns in German.
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const text = bytes.toString("utf8");
  expect(text).toContain(";");
  // Bookings of the closed months, so September at the e2e date.
  expect(text).toMatch(/\nBuchungen\r?\n/);
  expect(text).toMatch(/\.09\.2026;/);
});

test("exports a PDF from the forecast", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "One export per run is enough");
  await signInAs(page);
  await page.goto("/prognose#export");
  const panel = page.locator("#export");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    panel.getByRole("button", { name: "Herunterladen" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const bytes = await readFile((await download.path())!);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
});

test("the savings goals call the Notgroschen late", async ({ page }) => {
  await signInAs(page);
  await page.goto("/sparziele");
  const card = page.getByRole("region", { name: "Notgroschen" });
  await expect(card.getByText("Verzögert")).toBeVisible();
});
