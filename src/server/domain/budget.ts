export type BudgetEntry = {
  categoryId: string;
  effectiveFrom: string;
  amountCents: number;
};

export type CategoryStatus = "OK" | "WARN" | "FULL" | "OVER";

/**
 * The budget per category in a month: the entry with the largest effectiveFrom <= month.
 * A category whose entries all start later gets 0.
 */
export function budgetForMonth(budgets: BudgetEntry[], month: string): Map<string, number> {
  const latest = new Map<string, BudgetEntry>();
  const result = new Map<string, number>();

  for (const entry of budgets) {
    if (!result.has(entry.categoryId)) result.set(entry.categoryId, 0);
    if (entry.effectiveFrom > month) continue;

    const current = latest.get(entry.categoryId);
    if (!current || entry.effectiveFrom > current.effectiveFrom) {
      latest.set(entry.categoryId, entry);
      result.set(entry.categoryId, entry.amountCents);
    }
  }
  return result;
}

/** Spent as a rounded percentage of the budget. Without a budget there is nothing to measure: 0. */
export function utilizationPct(spentCents: number, budgetCents: number): number {
  return budgetCents > 0 ? Math.round((spentCents / budgetCents) * 100) : 0;
}

export type OverviewCategory = {
  id: string;
  name: string;
  color: string;
  budgetCents: number;
  spentCents: number;
};

/** The figures of the budget view for one month, built from budgets and spending per category. */
export function buildBudgetOverview(
  categories: OverviewCategory[],
  settings: { warnThresholdPct: number; monthlyTotalCents: number | null },
) {
  const assignedCents = categories.reduce((sum, category) => sum + category.budgetCents, 0);
  const { warnThresholdPct, monthlyTotalCents } = settings;

  return {
    totalCents: monthlyTotalCents ?? assignedCents,
    assignedCents,
    freeCents: monthlyTotalCents === null ? null : monthlyTotalCents - assignedCents,
    spentCents: categories.reduce((sum, category) => sum + category.spentCents, 0),
    warnThresholdPct,
    categories: categories.map((category) => ({
      ...category,
      utilizationPct: utilizationPct(category.spentCents, category.budgetCents),
      status: categoryStatus(category.spentCents, category.budgetCents, warnThresholdPct),
      budgetSharePct: utilizationPct(category.budgetCents, assignedCents),
    })),
  };
}

export function categoryStatus(
  spentCents: number,
  budgetCents: number,
  thresholdPct: number,
): CategoryStatus {
  if (spentCents > budgetCents) return "OVER";
  // A category without budget and without spending has nothing to report.
  if (budgetCents === 0) return "OK";
  if (spentCents === budgetCents) return "FULL";
  return utilizationPct(spentCents, budgetCents) >= thresholdPct ? "WARN" : "OK";
}
