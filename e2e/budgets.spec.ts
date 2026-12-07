import { expect, test, type Page } from "@playwright/test";
import { E2E_URL } from "./env";
import { signInAs, signInAsNewUser } from "./helpers";

async function api<T>(page: Page, path: string, init?: { method?: string; data?: unknown }) {
  const response = await page.request.fetch(`${E2E_URL}${path}`, {
    method: init?.method ?? "GET",
    headers: { origin: E2E_URL },
    data: init?.data,
  });
  expect(response.ok(), `${path}: ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}

type Budgets = {
  categories: { id: string; name: string; budgetCents: number; spentCents: number }[];
};

test("a warning threshold of 90 % puts Abos & Verträge back within budget", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Desktop table");
  await signInAs(page);
  try {
    await page.goto("/budgets");
    const row = page.getByRole("row", { name: /Abos & Verträge/ });
    await expect(row).toContainText("Warnschwelle");

    const slider = page.getByRole("slider", { name: /Warnung ab/ });
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    // The status changes while the slider moves, before anything is saved.
    await expect(row).toContainText("Im Rahmen");
    await expect(page.getByText("Warnung ab 90 % gespeichert")).toBeVisible();

    await page.goto("/uebersicht");
    await expect(
      page.getByRole("img", { name: /Abos & Verträge: 86 Prozent des Budgets, im Rahmen/ }).first(),
    ).toBeAttached();
  } finally {
    await api(page, "/api/me/settings", { method: "PATCH", data: { warnThresholdPct: 80 } });
  }
});

test("a budget changes in its row with Enter, and Esc cancels", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Desktop table");
  await signInAsNewUser(page, "budgetrow");
  await page.goto("/budgets");
  const input = page.getByLabel("Budget Freizeit");
  await input.fill("150,00");
  await input.press("Escape");
  await expect(input).toHaveValue("0,00");
  await input.fill("150,00");
  await input.press("Enter");
  await expect(page.getByText("Budget gespeichert")).toBeVisible();
  const budgets = await api<Budgets>(page, "/api/budgets/2026-10");
  expect(budgets.categories.find((row) => row.name === "Freizeit")?.budgetCents).toBe(15000);
});

test("taking a recommendation changes the budgets from next month on", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Changes the demo data once");
  await signInAs(page);
  const before = await api<Budgets>(page, "/api/budgets/2026-10");
  const proposal = await api<{ balance: { items: { categoryId: string; amountCents: number }[] } }>(
    page,
    "/api/recommendations",
  );
  expect(proposal.balance.items.length).toBeGreaterThan(0);

  await page.goto("/budgets");
  await page.getByRole("button", { name: "Übernehmen" }).click();
  await expect(page.getByText("Die neuen Budgets gelten ab November 2026.")).toBeVisible();

  const october = await api<Budgets>(page, "/api/budgets/2026-10");
  const november = await api<Budgets>(page, "/api/budgets/2026-11");
  expect(october.categories.map((row) => row.budgetCents)).toEqual(
    before.categories.map((row) => row.budgetCents),
  );
  for (const item of proposal.balance.items) {
    expect(november.categories.find((row) => row.id === item.categoryId)?.budgetCents).toBe(
      item.amountCents,
    );
  }
});

test("deleting Gesundheit moves its bookings to Sonstiges and keeps the sums", async ({ page }) => {
  await signInAsNewUser(page, "deletecat");
  const { items: categories } = await api<{ items: { id: string; name: string }[] }>(
    page,
    "/api/categories",
  );
  // New users start without Gesundheit; it is created as in the demo data.
  const health = await api<{ id: string }>(page, "/api/categories", {
    method: "POST",
    data: { name: "Gesundheit", kind: "EXPENSE", budgetCents: 8000 },
  });
  for (const [description, amountCents] of [
    ["Apotheke", 2450],
    ["Zahnarzt", 6000],
  ] as const) {
    await api(page, "/api/transactions", {
      method: "POST",
      data: {
        type: "EXPENSE",
        amountCents,
        date: "2026-10-08",
        description,
        categoryId: health.id,
      },
    });
  }
  type Dashboard = { totals: { expenseCents: number; incomeCents: number } };
  const before = await api<Dashboard>(page, "/api/dashboard?month=2026-10");

  await page.goto("/budgets");
  await page.getByRole("button", { name: "Gesundheit löschen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Löschen" }).click();
  await expect(dialog).toContainText("2 Buchungen sind dieser Kategorie zugeordnet");
  await expect(dialog.getByLabel("Verschieben nach")).toHaveValue(
    categories.find((c) => c.name === "Sonstiges")!.id,
  );
  await dialog.getByRole("button", { name: "Löschen und verschieben" }).click();
  await expect(page.getByText("Kategorie Gesundheit gelöscht")).toBeVisible();
  await expect(page.getByRole("button", { name: "Gesundheit löschen" })).toHaveCount(0);

  const after = await api<Dashboard>(page, "/api/dashboard?month=2026-10");
  // The sums of the bookings stay; only the budget of Gesundheit becomes free.
  expect(after.totals.expenseCents).toBe(before.totals.expenseCents);
  expect(after.totals.incomeCents).toBe(before.totals.incomeCents);
  const budgets = await api<Budgets>(page, "/api/budgets/2026-10");
  expect(budgets.categories.find((row) => row.name === "Sonstiges")?.spentCents).toBe(8450);
});

test("creates a category with a colour chosen by keyboard", async ({ page }) => {
  await signInAsNewUser(page, "newcat");
  await page.goto("/budgets");
  await page.getByLabel("Name").fill("Haustier");
  await page.getByRole("radio", { name: "Blau" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Orange" })).toHaveAttribute("aria-checked", "true");
  await page.getByLabel("Monatliches Budget").fill("40,00");
  await page.getByRole("button", { name: "Kategorie anlegen" }).click();
  await expect(page.getByText("Kategorie Haustier angelegt")).toBeVisible();
  const budgets = await api<Budgets>(page, "/api/budgets/2026-10");
  expect(budgets.categories.find((row) => row.name === "Haustier")?.budgetCents).toBe(4000);
});
