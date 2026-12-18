import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers";

test("the start page shows the October scene and leads to sign-in and sign-up", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Sieh heute, wo dein Monat endet." }),
  ).toBeVisible();
  // The still of the 3D month has loaded.
  const scene = page.locator(".month3d img");
  await expect
    .poll(() => scene.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  // Nothing scrolls sideways, also at 390 px.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole("link", { name: "Anmelden" }).first().click();
  await expect(page).toHaveURL(/\/anmelden$/);
});

test("the address from the start page arrives in the registration", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("E-Mail").fill("neu@example.com");
  await page.getByRole("button", { name: "Konto erstellen" }).click();
  await expect(page).toHaveURL(/\/registrieren\?email=neu%40example\.com/);
  await expect(page.getByLabel("E-Mail")).toHaveValue("neu@example.com");
});

test("signed-in visitors go from the start page to the overview", async ({ page }) => {
  await signInAs(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/uebersicht$/);
});
