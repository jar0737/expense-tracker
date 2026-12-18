import { expect, test, type Page } from "@playwright/test";
import { E2E_URL } from "./env";
import { isPhone, signInAs, signInAsNewUser, waitForHydration } from "./helpers";

// A 1×1 PNG as a stand-in for a photographed receipt.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

/** Opens the entry page and waits until React has taken over the form. */
async function openEntry(page: Page) {
  await page.goto("/erfassen");
  await expect(page.getByText(/Noch keine Vorlagen|Häufige Buchungen/).first()).toBeVisible();
  await expect(page.getByText("Vorlagen werden geladen …")).toHaveCount(0);
}

async function enterExpense(page: Page, amount: string, category: string, description: string) {
  await openEntry(page);
  await page.getByLabel("Betrag", { exact: true }).fill(amount);
  await page.getByRole("radio", { name: category }).click();
  await page.getByLabel("Beschreibung", { exact: true }).fill(description);
}

async function countBookings(page: Page) {
  const response = await page.request.get(`${E2E_URL}/api/transactions?limit=100`);
  return ((await response.json()) as { items: unknown[] }).items.length;
}

test("enters an expense; the list and the overview show it", async ({ page }) => {
  await signInAsNewUser(page, "entry");
  await enterExpense(page, "24,50", "Freizeit", "Kinokarten");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page).toHaveURL(/\/buchungen/);
  await expect(page.getByText("Kinokarten").locator("visible=true").first()).toBeVisible();
  await page.goto("/uebersicht");
  await expect(page.getByText("Kinokarten").locator("visible=true").first()).toBeAttached();
});

test("keeps the category for the next entry", async ({ page }) => {
  await signInAsNewUser(page, "again");
  await enterExpense(page, "3,20", "Lebensmittel", "Bäcker");
  await page.getByRole("button", { name: /Speichern und weitere erfassen|Weitere/ }).click();
  await expect(page.getByLabel("Betrag", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Betrag", { exact: true })).toHaveValue("");
  await expect(page.getByRole("radio", { name: "Lebensmittel" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  expect(await countBookings(page)).toBe(1);
});

test("searches for rewe and filters on Freizeit through the URL", async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), "Desktop table");
  await signInAs(page);
  await page.goto("/buchungen");
  await waitForHydration(page, "input[type='search']");
  await page.getByLabel("Suche").fill("rewe");
  await expect(page).toHaveURL(/q=rewe/);
  const table = page.getByRole("table");
  await expect(table.getByText("REWE Wocheneinkauf")).toBeVisible();
  await expect(table.getByText("Aldi Süd")).toHaveCount(0);

  await page.goto("/buchungen");
  await page.getByLabel("Kategorie").selectOption({ label: "Freizeit" });
  await expect(page).toHaveURL(/kategorie=/);
  await expect(table.getByText("Konzertkarten")).toBeVisible();
  await expect(table.getByText("REWE Wocheneinkauf")).toHaveCount(0);

  // The filtered view survives a reload, so a link to it works.
  await page.reload();
  await expect(page.getByLabel("Kategorie")).toHaveValue(/.+/);
  await expect(table.getByText("REWE Wocheneinkauf")).toHaveCount(0);
});

test("edits a booking and undoes a deletion", async ({ page }) => {
  await signInAsNewUser(page, "edit");
  await enterExpense(page, "8,00", "Freizeit", "Eis");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page).toHaveURL(/\/buchungen/);

  await page.getByRole("button", { name: "Eis bearbeiten" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Beschreibung").fill("Eiscafé");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Eiscafé").locator("visible=true").first()).toBeVisible();

  await page.getByRole("button", { name: "Eiscafé löschen" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText("Noch keine Buchungen in diesem Zeitraum.")).toBeVisible();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByText("Eiscafé").locator("visible=true").first()).toBeVisible();
  expect(await countBookings(page)).toBe(1);
});

test("saves four rows at once, and nothing when one is wrong", async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), "The table is for larger screens");
  await signInAsNewUser(page, "bulk");
  await openEntry(page);
  const rows = [
    ["Miete", "Wohnen", "950,00"],
    ["Wocheneinkauf", "Lebensmittel", "61,20"],
    ["Kino", "Freizeit", "22,00"],
    ["Tanken", "Mobilität", ""],
  ];
  for (const [index, [text, category, amount]] of rows.entries()) {
    await page.getByLabel(`Beschreibung, Zeile ${index + 1}`).fill(text!);
    await page.getByLabel(`Kategorie, Zeile ${index + 1}`).selectOption({ label: category! });
    await page.getByLabel(`Betrag, Zeile ${index + 1}`).fill(amount!);
  }
  await page.getByRole("button", { name: "Alle speichern" }).click();
  await expect(page.getByText(/Zeile 4: Bitte prüfe: Betrag/)).toBeVisible();
  expect(await countBookings(page)).toBe(0);

  // Enter moves on like Tab.
  await page.getByLabel("Betrag, Zeile 4").fill("55,00");
  await page.getByLabel("Betrag, Zeile 4").press("Enter");
  await expect(page.getByLabel("Monatlich wiederkehrend, Zeile 4")).toBeFocused();

  await page.getByRole("button", { name: "Alle speichern" }).click();
  await expect(page.getByText("4 Buchungen gespeichert")).toBeVisible();
  expect(await countBookings(page)).toBe(4);
});

test("saves the input as a template and applies it", async ({ page }) => {
  await signInAsNewUser(page, "template");
  await enterExpense(page, "4,80", "Lebensmittel", "Kaffee und Brötchen");
  await page.getByRole("button", { name: "Aktuelle Eingabe als Vorlage speichern" }).click();
  await expect(page.getByText("Vorlage gespeichert")).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: /Vorlage übernehmen: .*Kaffee und Brötchen/ }).click();
  await expect(page.getByLabel("Betrag", { exact: true })).toHaveValue("4,80");
  await expect(page.getByLabel("Beschreibung", { exact: true })).toHaveValue("Kaffee und Brötchen");
  await expect(page.getByRole("radio", { name: "Lebensmittel" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("links a receipt from the phone with the booking", async ({ page }, testInfo) => {
  test.skip(!isPhone(testInfo), "Upload from the phone");
  await signInAsNewUser(page, "receipt");
  await enterExpense(page, "64,30", "Lebensmittel", "REWE");
  await expect(page.getByLabel("Beleg auswählen")).toHaveAttribute("capture", "environment");
  await page
    .getByLabel("Beleg auswählen")
    .setInputFiles({ name: "beleg.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText("beleg.png")).toBeVisible();
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page).toHaveURL(/\/buchungen/);
  await expect(
    page.getByText("Beleg", { exact: true }).locator("visible=true").first(),
  ).toBeVisible();
});

test("rejects a file that is not a receipt", async ({ page }) => {
  await signInAsNewUser(page, "wrongfile");
  await openEntry(page);
  await page
    .getByLabel("Beleg auswählen")
    .setInputFiles({ name: "notiz.txt", mimeType: "text/plain", buffer: Buffer.from("hallo") });
  await expect(page.getByRole("alert").filter({ hasText: "Bitte wähle ein Foto" })).toBeVisible();
});

test("enters an expense with the keyboard alone", async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), "Keyboard");
  await signInAsNewUser(page, "keys");
  await openEntry(page);
  await expect(page.getByLabel("Betrag", { exact: true })).toBeFocused();
  await page.keyboard.type("12,00");
  await expect(page.getByLabel("Betrag", { exact: true })).toHaveValue("12,00");
  // Tab to the first category chip, then on to the third.
  for (let step = 0; step < 3; step++) await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "Mobilität" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByLabel("Beschreibung", { exact: true }).focus();
  await page.keyboard.type("Parken");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/buchungen/);
  await expect(page.getByText("Parken").locator("visible=true").first()).toBeVisible();
});
