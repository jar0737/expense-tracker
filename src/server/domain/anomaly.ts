const HOUR_MS = 3_600_000;

export type AnomalyExpense = { id: string; amountCents: number; bookedAt: Date };

export type AnomalySettings = { count: number; minCents: number; windowHours: number };

export type AnomalyWindow = {
  from: Date;
  to: Date;
  transactionIds: string[];
  totalCents: number;
};

/**
 * Periods with at least `count` expenses above `minCents` within `windowHours`. Windows that share
 * an expense become one.
 */
export function findAnomalyWindows(
  expenses: AnomalyExpense[],
  { count, minCents, windowHours }: AnomalySettings,
): AnomalyWindow[] {
  const large = expenses
    .filter((expense) => expense.amountCents > minCents)
    .sort((a, b) => a.bookedAt.getTime() - b.bookedAt.getTime());

  const hits: { first: number; last: number }[] = [];
  let first = 0;
  for (let last = 0; last < large.length; last++) {
    const end = large[last]!.bookedAt.getTime();
    while (end - large[first]!.bookedAt.getTime() > windowHours * HOUR_MS) first += 1;
    if (last - first + 1 < count) continue;

    const previous = hits.at(-1);
    if (previous && first <= previous.last) previous.last = last;
    else hits.push({ first, last });
  }

  return hits.map((hit) => {
    const members = large.slice(hit.first, hit.last + 1);
    return {
      from: members[0]!.bookedAt,
      to: members.at(-1)!.bookedAt,
      transactionIds: members.map((expense) => expense.id),
      totalCents: members.reduce((sum, expense) => sum + expense.amountCents, 0),
    };
  });
}
