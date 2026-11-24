const MIN_EXCEEDED_MONTHS = 3;
const LOW_UTILIZATION_PCT = 60;
const STEP_CENTS = 1000;

export type RecommendationCategory = {
  id: string;
  name: string;
  /** The budget from next month on, which a recommendation would replace. */
  currentCents: number;
  /** The closed months, oldest first. Months without a budget say nothing about it. */
  months: { spentCents: number; budgetCents: number }[];
};

export type Recommendation = {
  categoryId: string;
  name: string;
  kind: "RAISE" | "LOWER";
  currentCents: number;
  proposedCents: number;
  deltaCents: number;
  reason: string;
};

type Move = { fromCategoryId: string; toCategoryId: string; amountCents: number };

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** The value below which the given share lies, interpolated between neighbours as in Excel. */
export function percentile(values: number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * share;
  const below = sorted[Math.floor(position)]!;
  const above = sorted[Math.ceil(position)]!;
  return below + (above - below) * (position - Math.floor(position));
}

/** Rounds up to full 10 €. Whole cents first, so a float tail cannot add another step. */
function roundUp(cents: number): number {
  return Math.ceil(Math.round(cents) / STEP_CENTS) * STEP_CENTS;
}

function recommend(category: RecommendationCategory): Recommendation | null {
  const { id, name, currentCents } = category;
  const months = category.months.filter((month) => month.budgetCents > 0);
  if (months.length === 0 || currentCents === 0) return null;

  const spent = months.map((month) => month.spentCents);
  const build = (
    kind: Recommendation["kind"],
    proposedCents: number,
    reason: string,
  ): Recommendation => ({
    categoryId: id,
    name,
    kind,
    currentCents,
    proposedCents,
    deltaCents: proposedCents - currentCents,
    reason,
  });

  const exceeded = months.filter((month) => month.spentCents > month.budgetCents).length;
  if (exceeded >= MIN_EXCEEDED_MONTHS) {
    const proposed = roundUp(percentile(spent, 0.75));
    if (proposed <= currentCents) return null;
    const reason = `${name} lag in ${exceeded} der letzten ${months.length} Monate über Budget.`;
    return build("RAISE", proposed, reason);
  }

  const average =
    sum(months.map((month) => (month.spentCents / month.budgetCents) * 100)) / months.length;
  if (average < LOW_UTILIZATION_PCT) {
    const proposed = roundUp((sum(spent) / spent.length) * 1.1);
    if (proposed >= currentCents) return null;
    const reason = `${name} nutzt im Schnitt nur ${Math.round(average)} % des Budgets.`;
    return build("LOWER", proposed, reason);
  }
  return null;
}

/** Pays the raises out of the cuts, the largest cut first, so the monthly budget stays the same. */
function balanceOut(items: Recommendation[]) {
  const raises = items.filter((item) => item.kind === "RAISE");
  const cuts = items
    .filter((item) => item.kind === "LOWER")
    .map((item) => ({ ...item, leftCents: -item.deltaCents }))
    .sort((a, b) => b.leftCents - a.leftCents);

  const moves: Move[] = [];
  for (const raise of raises) {
    let needed = raise.deltaCents;
    for (const cut of cuts) {
      const amountCents = Math.min(needed, cut.leftCents);
      if (amountCents === 0) continue;
      moves.push({ fromCategoryId: cut.categoryId, toCategoryId: raise.categoryId, amountCents });
      cut.leftCents -= amountCents;
      needed -= amountCents;
    }
  }

  const raiseCents = sum(raises.map((item) => item.deltaCents));
  const lowerCents = sum(cuts.map((cut) => -cut.deltaCents));
  const coveredCents = sum(moves.map((move) => move.amountCents));
  return {
    raiseCents,
    lowerCents,
    missingCents: raiseCents - coveredCents,
    freedCents: lowerCents - coveredCents,
    netCents: raiseCents - lowerCents,
    moves,
    /** The budgets that carry out the moves, ready for /api/recommendations/apply. */
    items: [
      ...raises.map((item) => ({ categoryId: item.categoryId, amountCents: item.proposedCents })),
      ...cuts
        .filter((cut) => cut.leftCents < -cut.deltaCents)
        .map((cut) => ({
          categoryId: cut.categoryId,
          amountCents: cut.proposedCents + cut.leftCents,
        })),
    ],
  };
}

export function recommendBudgets(categories: RecommendationCategory[]) {
  const items = categories.map(recommend).filter((item) => item !== null);
  return { items, balance: balanceOut(items) };
}
