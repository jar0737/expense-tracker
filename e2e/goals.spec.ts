import { expect, test } from "@playwright/test";
import { isFirstDesktop, signInAs, signInAsNewUser } from "./helpers";

test("saves a 60/40 split and shows it for 312,40 €", async ({ page }, testInfo) => {
  test.skip(!isFirstDesktop(testInfo), "Changes the demo data once");
  await signInAs(page);
  await page.goto("/sparziele");
  await expect(page.getByText("3.620,00 € insgesamt gespart")).toBeVisible();
  const slider = page.getByRole("slider", { name: /Anteil für Notgroschen/ });
  await expect(slider).toHaveValue("70");
  await slider.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("Verteilung gespeichert")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("slider", { name: /Anteil für Notgroschen/ })).toHaveValue("60");
  await expect(
    page.getByText(/312,40\s€: 187,44\s€ Notgroschen, 124,96\s€ Urlaub Portugal/),
  ).toBeVisible();
  await expect(
    page.getByText("Im Juli wurde das Budget überschritten, deshalb gab es keinen Übertrag."),
  ).toBeVisible();
});

test("creates, edits and archives a goal; three goals need shares that add up to 100", async ({
  page,
}) => {
  await signInAsNewUser(page, "goals");
  await page.goto("/sparziele");
  await expect(page.getByText("Noch kein Sparziel")).toBeVisible();

  for (const [name, target, date] of [
    ["Fahrrad", "1.200,00", "2027-06-30"],
    ["Laptop", "900,00", "2027-03-31"],
    ["Urlaub", "2.000,00", "2027-08-31"],
  ]) {
    const form = page.locator("#neues-ziel");
    await form.getByLabel("Name").fill(name!);
    await form.getByLabel("Zielbetrag").fill(target!);
    await form.getByLabel("Zieldatum").fill(date!);
    await form.getByRole("button", { name: "Sparziel anlegen" }).click();
    await expect(page.getByRole("heading", { name: name!, level: 2 })).toBeVisible();
  }

  const share = (name: string) => page.getByLabel(`Anteil für ${name} in %`);
  await share("Fahrrad").fill("50");
  await share("Laptop").fill("30");
  await share("Urlaub").fill("10");
  await expect(page.getByText("Zusammen 90 %. Es fehlen noch 10 %.")).toBeVisible();
  await share("Urlaub").fill("20");
  await expect(page.getByText("Zusammen 100 %, passt.")).toBeVisible();
  await page.getByRole("button", { name: "Verteilung speichern" }).click();
  await expect(page.getByText("Verteilung gespeichert")).toBeVisible();

  await page.getByRole("button", { name: "Bearbeiten" }).nth(1).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Neuer Laptop");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { name: "Neuer Laptop", level: 2 })).toBeVisible();

  await page.getByRole("button", { name: "Bearbeiten" }).nth(1).click();
  await page.getByRole("dialog").getByRole("button", { name: "Ziel archivieren" }).click();
  await expect(page.getByRole("heading", { name: "Neuer Laptop", level: 2 })).toHaveCount(0);
  await expect(page.getByRole("slider", { name: /Anteil für Fahrrad/ })).toBeVisible();
});
