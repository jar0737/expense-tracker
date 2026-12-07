export interface Impact {
  spentCents: number;
  newCents: number;
  budgetCents: number;
  afterCents: number;
  /** Share of the budget after this booking, rounded; null without a budget. */
  pct: number | null;
  overCents: number;
}

/** What a new expense does to its category budget, computed while typing. */
export function impactOf(spentCents: number, budgetCents: number, amountCents: number): Impact {
  const newCents = Math.max(0, amountCents);
  const afterCents = spentCents + newCents;
  return {
    spentCents,
    newCents,
    budgetCents,
    afterCents,
    pct: budgetCents > 0 ? Math.round((afterCents / budgetCents) * 100) : null,
    overCents: budgetCents > 0 ? Math.max(0, afterCents - budgetCents) : 0,
  };
}
