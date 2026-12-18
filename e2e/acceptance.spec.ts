import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_URL } from "./env";
import { isFirstDesktop, isPhone, signInAs, signInAsNewUser } from "./helpers";

/** Step 21: accessibility, keyboard, motion. */

const PUBLIC_PAGES = ["/", "/anmelden", "/registrieren", "/passwort-vergessen"];
const APP_PAGES = [
  "/uebersicht",
  "/buchungen",
  "/erfassen",
  "/budgets",
  "/sparziele",
  "/auswertung",
  "/prognose",
  "/konto",
];
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function seriousViolations(page: Page, path: string) {
  const result = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return result.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .flatMap((violation) =>
      violation.nodes.map(
        (node) => `${path}: [${violation.id}] ${node.target.join(" ")} – ${node.failureSummary}`,
      ),
    );
}

async function setTheme(page: Page, theme: "DARK" | "LIGHT") {
  const response = await page.request.patch(`${E2E_URL}/api/me/settings`, {
    headers: { origin: E2E_URL },
    data: { theme },
  });
  expect(response.ok()).toBe(true);
}

for (const theme of ["dark", "light"] as const) {
  test(`axe finds no serious problems on any page in the ${theme} theme`, async ({
    page,
  }, testInfo) => {
    test.skip(!isFirstDesktop(testInfo), "The markup is the same in every browser");
    test.setTimeout(180_000);
    const problems: string[] = [];

    // Public pages follow the system setting.
    await page.emulateMedia({ colorScheme: theme });
    for (const path of PUBLIC_PAGES) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      problems.push(...(await seriousViolations(page, path)));
    }

    await signInAs(page);
    await setTheme(page, theme === "light" ? "LIGHT" : "DARK");
    try {
      for (const path of APP_PAGES) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
        await page.waitForTimeout(1_000);
        problems.push(...(await seriousViolations(page, path)));
      }
    } finally {
      await setTheme(page, "DARK");
    }
    expect(problems, problems.join("\n")).toEqual([]);
  });
}

/** Presses Tab until the target has the focus, as a keyboard user would. */
async function tabTo(page: Page, target: Locator, limit = 80) {
  for (let step = 0; step < limit; step++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached ${target}`);
}

test("enter a booking, change a budget and export with the keyboard alone", async ({
  page,
  browserName,
}, testInfo) => {
  test.skip(isPhone(testInfo), "Keyboard");
  test.skip(
    browserName === "webkit",
    "Safari moves Tab only between fields unless full keyboard access is turned on",
  );
  test.setTimeout(120_000);
  await signInAsNewUser(page, "keyboard");

  // Enter
  await page.goto("/erfassen");
  await expect(page.getByText(/Noch keine Vorlagen|Häufige Buchungen/).first()).toBeVisible();
  const amount = page.getByLabel("Betrag", { exact: true });
  await tabTo(page, amount);
  await page.keyboard.type("23,50");
  await tabTo(page, page.getByRole("radio", { name: "Lebensmittel" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("radio", { name: "Lebensmittel" })).toBeChecked();
  await tabTo(page, page.getByLabel("Beschreibung", { exact: true }));
  await page.keyboard.type("Wochenmarkt");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/buchungen/);
  await expect(page.getByText("Wochenmarkt").locator("visible=true").first()).toBeVisible();

  // Change a budget
  await page.goto("/budgets");
  const budget = page.getByLabel("Budget Freizeit");
  await tabTo(page, budget);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("150,00");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Budget gespeichert")).toBeVisible();

  // Export
  await page.goto("/buchungen");
  await tabTo(page, page.getByRole("button", { name: "Exportieren" }));
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const bookings = dialog.getByLabel("Buchungen");
  await tabTo(page, bookings);
  if (!(await bookings.isChecked())) await page.keyboard.press("Space");
  await expect(bookings).toBeChecked();
  // A radio group takes one Tab stop; the arrow keys choose inside it.
  const csv = dialog.getByRole("radio", { name: /CSV für Excel/ });
  await tabTo(page, dialog.getByRole("radio", { checked: true }));
  for (let step = 0; step < 4 && !(await csv.isChecked()); step++)
    await page.keyboard.press("ArrowDown");
  await expect(csv).toBeChecked();
  await tabTo(page, dialog.getByRole("button", { name: "Herunterladen" }));
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.keyboard.press("Enter"),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
});

/**
 * Records in the page every frame in which something in <main> moves: a running animation, or
 * a style or text change made by a script (Motion runs transforms and the count-up per frame).
 */
async function recordMotion(page: Page) {
  await page.addInitScript(() => {
    const changes: number[] = [];
    (window as unknown as { __motion: number[] }).__motion = changes;
    const inMain = (node: Node | null) => {
      const element = node instanceof Element ? node : (node?.parentElement ?? null);
      return Boolean(element?.closest("main"));
    };
    document.addEventListener("DOMContentLoaded", () => {
      new MutationObserver((records) => {
        // Comment nodes are React's markers, not text on the screen.
        const visible = records.filter(
          (record) => record.type === "attributes" || record.target.nodeType === Node.TEXT_NODE,
        );
        if (visible.some((record) => inMain(record.target))) changes.push(performance.now());
      }).observe(document.documentElement, {
        subtree: true,
        attributes: true,
        attributeFilter: ["style"],
        characterData: true,
      });
      const tick = () => {
        const running = document.getAnimations().some(
          (animation) =>
            animation.playState === "running" &&
            // Reduced motion shortens CSS transitions to 0.01 ms; those do not move anything.
            Number(animation.effect?.getComputedTiming().duration ?? 0) > 1 &&
            inMain((animation.effect as KeyframeEffect | null)?.target ?? null),
        );
        if (running) changes.push(performance.now());
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  });
}

async function motionSpan(page: Page) {
  // Longer than any sequence, so the last frame is in.
  await page.waitForTimeout(3_000);
  const changes = await page.evaluate(() => (window as unknown as { __motion: number[] }).__motion);
  return changes.length === 0 ? 0 : Math.max(...changes) - Math.min(...changes);
}

test("the loading sequence of the overview ends within 1.6 seconds", async ({ page }) => {
  await signInAs(page);
  await recordMotion(page);
  await page.goto("/uebersicht");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const span = await motionSpan(page);
  expect(span).toBeGreaterThan(500);
  expect(span).toBeLessThanOrEqual(1_600);
});

test("with reduced motion nothing on the overview moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signInAs(page);
  await recordMotion(page);
  await page.goto("/uebersicht");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // At most one frame that sets the end values.
  expect(await motionSpan(page)).toBeLessThan(50);
  const running = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.playState === "running" &&
            Number(animation.effect?.getComputedTiming().duration ?? 0) > 1,
        ).length,
  );
  expect(running).toBe(0);
});
