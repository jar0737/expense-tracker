import { describe, expect, it } from "vitest";
import {
  budgetForMonth,
  buildBudgetOverview,
  categoryStatus,
  utilizationPct,
} from "@/server/domain/budget";

describe("budgetForMonth", () => {
  const budgets = [
    { categoryId: "a", effectiveFrom: "2025-11", amountCents: 10000 },
    { categoryId: "a", effectiveFrom: "2026-06", amountCents: 20000 },
    { categoryId: "a", effectiveFrom: "2026-03", amountCents: 15000 },
    { categoryId: "b", effectiveFrom: "2026-02", amountCents: 5000 },
  ];

  it.each([
    ["2025-11", 10000],
    ["2026-02", 10000],
    ["2026-03", 15000],
    ["2026-05", 15000],
    ["2026-06", 20000],
    ["2027-01", 20000],
  ])("picks the latest entry that applies in %s", (month, expected) => {
    expect(budgetForMonth(budgets, month).get("a")).toBe(expected);
  });

  it("gives 0 for a month before the first entry", () => {
    expect(budgetForMonth(budgets, "2026-01").get("b")).toBe(0);
    expect(budgetForMonth(budgets, "2025-10").get("a")).toBe(0);
  });

  it("handles each category on its own and an empty list", () => {
    expect(budgetForMonth(budgets, "2026-02").get("b")).toBe(5000);
    expect(budgetForMonth([], "2026-02").size).toBe(0);
  });
});

describe("utilizationPct", () => {
  it("rounds to a whole number", () => {
    expect(utilizationPct(23150, 20000)).toBe(116);
    expect(utilizationPct(9497, 11000)).toBe(86);
  });

  it("is 0 without a budget", () => {
    expect(utilizationPct(500, 0)).toBe(0);
  });
});

describe("buildBudgetOverview", () => {
  const categories = [
    { id: "a", name: "A", color: "#000", budgetCents: 7500, spentCents: 8000 },
    { id: "b", name: "B", color: "#111", budgetCents: 2500, spentCents: 100 },
  ];

  it("adds up and derives status and share per category", () => {
    const view = buildBudgetOverview(categories, { warnThresholdPct: 80, monthlyTotalCents: null });
    expect(view).toMatchObject({
      totalCents: 10000,
      assignedCents: 10000,
      freeCents: null,
      spentCents: 8100,
      warnThresholdPct: 80,
    });
    expect(view.categories[0]).toMatchObject({
      utilizationPct: 107,
      status: "OVER",
      budgetSharePct: 75,
    });
  });

  it("derives what is free from a set total, also when it is negative", () => {
    const settings = { warnThresholdPct: 80, monthlyTotalCents: 8000 };
    expect(buildBudgetOverview(categories, settings)).toMatchObject({
      totalCents: 8000,
      freeCents: -2000,
    });
  });

  it("copes with no budgets at all", () => {
    const view = buildBudgetOverview(
      [{ id: "a", name: "A", color: "#000", budgetCents: 0, spentCents: 0 }],
      { warnThresholdPct: 80, monthlyTotalCents: null },
    );
    expect(view.categories[0]).toMatchObject({ budgetSharePct: 0, status: "OK" });
  });
});

describe("categoryStatus", () => {
  it.each([
    [7900, "OK"], // 79 %
    [8000, "WARN"], // 80 %
    [9999, "WARN"], // just below the budget
    [10000, "FULL"], // 100 %
    [10001, "OVER"], // just above the budget
    [10100, "OVER"], // 101 %
  ])("with %i of 10000 cents is %s", (spent, expected) => {
    expect(categoryStatus(spent, 10000, 80)).toBe(expected);
  });

  it("respects the threshold", () => {
    expect(categoryStatus(5000, 10000, 50)).toBe("WARN");
    expect(categoryStatus(7900, 10000, 80)).toBe("OK");
  });

  it("uses the rounded percentage at the threshold", () => {
    expect(categoryStatus(7950, 10000, 80)).toBe("WARN");
  });

  it("handles a category without budget", () => {
    expect(categoryStatus(0, 0, 80)).toBe("OK");
    expect(categoryStatus(1, 0, 80)).toBe("OVER");
  });
});
