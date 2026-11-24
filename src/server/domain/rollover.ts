export type RolloverGoal = {
  id: string;
  sharePct: number;
  currentCents: number;
  targetCents: number;
};

/** What is left of a month's budget. Counted over the sum of all budgets, never negative. */
export function computeRollover(budgetCents: number, expenseCents: number): number {
  return Math.max(0, budgetCents - expenseCents);
}

/**
 * Splits a rollover over the goals by share. Reached goals get nothing; their share passes to the
 * others in proportion. The rounding remainder goes to the highest share, so the parts always add
 * up to the whole rollover. Without an open goal nothing is handed out.
 */
export function distribute(
  rolloverCents: number,
  goals: RolloverGoal[],
): { goalId: string; amountCents: number }[] {
  const open = goals.filter((goal) => goal.currentCents < goal.targetCents);
  if (rolloverCents <= 0 || open.length === 0) return [];

  const shareSum = open.reduce((sum, goal) => sum + goal.sharePct, 0);
  const parts = open.map((goal) => ({
    goalId: goal.id,
    sharePct: goal.sharePct,
    amountCents: Math.floor(
      shareSum > 0 ? (rolloverCents * goal.sharePct) / shareSum : rolloverCents / open.length,
    ),
  }));
  const highest = parts.reduce((best, part) => (part.sharePct > best.sharePct ? part : best));
  highest.amountCents += rolloverCents - parts.reduce((sum, part) => sum + part.amountCents, 0);

  return parts
    .filter((part) => part.amountCents > 0)
    .map(({ goalId, amountCents }) => ({ goalId, amountCents }));
}
