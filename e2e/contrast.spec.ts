import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { E2E_URL } from "./env";
import { isFirstDesktop, signInAs } from "./helpers";

const PAGES = [
  "/uebersicht",
  "/buchungen",
  "/erfassen",
  "/budgets",
  "/sparziele",
  "/auswertung",
  "/prognose",
  "/konto",
];

async function setTheme(page: Page, theme: "DARK" | "LIGHT") {
  const response = await page.request.patch(`${E2E_URL}/api/me/settings`, {
    headers: { origin: E2E_URL },
    data: { theme },
  });
  expect(response.ok()).toBe(true);
}

/** Contrast of every page in both themes, checked by axe after the data has loaded. */
for (const theme of ["LIGHT", "DARK"] as const) {
  test(`all pages are readable in the ${theme.toLowerCase()} theme`, async ({ page }, testInfo) => {
    test.skip(!isFirstDesktop(testInfo), "Colours are the same in every browser");
    test.setTimeout(120_000);
    await signInAs(page);
    await setTheme(page, theme);
    try {
      for (const path of PAGES) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute(
          "data-theme",
          theme === "LIGHT" ? "light" : "dark",
        );
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
        // Let the entrance animations end, so axe sees the final colours.
        await page.waitForTimeout(1_000);
        const result = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
        const problems = result.violations.flatMap((violation) =>
          violation.nodes.map(
            (node) => `${path}: ${node.target.join(" ")} – ${node.failureSummary}`,
          ),
        );
        expect(problems, problems.join("\n")).toEqual([]);
      }
    } finally {
      await setTheme(page, "DARK");
    }
  });
}
