import { monthRange, monthsBetween } from "@/lib/dates";
import { budgetForMonth, type BudgetEntry } from "./budget";
import { occurrences, type RecurrenceRule } from "./recurrence";
import { computeRollover, distribute } from "./rollover";

/** Oldest month first; the latest month counts most. Fewer months use the last weights. */
const WEIGHTS = [1, 1, 1, 2, 2, 3];
const MIN_RANGE = 0.05;

export type ForecastRule = RecurrenceRule & { categoryId: string; amountCents: number };

export type ForecastInput = {
  /** Variable spending per category over the closed months, oldest first, all of equal length. */
  variable: Map<string, number[]>;
  rules: ForecastRule[];
  budgets: BudgetEntry[];
  months: string[];
};

type Range = { expectedCents: number; lowCents: number; highCents: number };

export type ForecastMonth = Range & {
  month: string;
  budgetCents: number;
  over: boolean;
  rolloverCents: number;
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function weightedAverage(values: number[]): number {
  if (values.length === 0) return 0;
  const recent = values.slice(-WEIGHTS.length);
  const weights = WEIGHTS.slice(-recent.length);
  return sum(recent.map((value, index) => value * weights[index]!)) / sum(weights);
}

export function stdDev(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = sum(values) / values.length;
  return Math.sqrt(sum(values.map((value) => (value - mean) ** 2)) / values.length);
}

/** What the rules will book in a month. A yearly rule counts only in the month it is due. */
export function expectedFix(rules: ForecastRule[], month: string): number {
  const [start, end] = monthRange(month);
  const lastMoment = new Date(end.getTime() - 1);
  return sum(rules.map((rule) => occurrences(rule, start, lastMoment).length * rule.amountCents));
}

function rangeAround(expected: number, deviation: number): Range {
  const spread = Math.max(deviation, expected * MIN_RANGE);
  return {
    expectedCents: Math.round(expected),
    lowCents: Math.max(0, Math.round(expected - spread)),
    highCents: Math.round(expected + spread),
  };
}

function monthlyTotals(variable: Map<string, number[]>): number[] {
  const series = [...variable.values()];
  return (series[0] ?? []).map((_, index) => sum(series.map((values) => values[index]!)));
}

/** Expected spending per month: fixed costs plus the weighted variable average, with its range. */
export function forecastMonths({
  variable,
  rules,
  budgets,
  months,
}: ForecastInput): ForecastMonth[] {
  const totals = monthlyTotals(variable);
  const variableCents = weightedAverage(totals);
  const deviation = stdDev(totals);

  return months.map((month) => {
    const range = rangeAround(expectedFix(rules, month) + variableCents, deviation);
    const budgetCents = sum([...budgetForMonth(budgets, month).values()]);
    return {
      month,
      ...range,
      budgetCents,
      over: range.expectedCents > budgetCents,
      rolloverCents: computeRollover(budgetCents, range.expectedCents),
    };
  });
}

/** Expected spending per category, as an average over the forecast months. */
export function forecastCategories({ variable, rules, months }: ForecastInput): Map<string, Range> {
  const ids = new Set([...variable.keys(), ...rules.map((rule) => rule.categoryId)]);
  return new Map(
    [...ids].map((id) => {
      const own = rules.filter((rule) => rule.categoryId === id);
      const values = variable.get(id) ?? [];
      const fix = sum(months.map((month) => expectedFix(own, month))) / Math.max(1, months.length);
      return [id, rangeAround(fix + weightedAverage(values), stdDev(values))];
    }),
  );
}

export type ProjectedGoal = {
  id: string;
  sharePct: number;
  currentCents: number;
  targetCents: number;
  targetMonth: string;
};

export type RolloverMonth = {
  month: string;
  rolloverCents: number;
  lowRolloverCents: number;
  highRolloverCents: number;
};

/** The balance of every goal after each rollover. Reached goals pass their share on. */
function balancesOver(goals: ProjectedGoal[], rollovers: number[]): Map<string, number[]> {
  const balance = new Map(goals.map((goal) => [goal.id, goal.currentCents]));
  const course = new Map(goals.map((goal) => [goal.id, [] as number[]]));
  for (const rollover of rollovers) {
    const open = goals.map((goal) => ({ ...goal, currentCents: balance.get(goal.id)! }));
    for (const { goalId, amountCents } of distribute(rollover, open)) {
      balance.set(goalId, balance.get(goalId)! + amountCents);
    }
    for (const goal of goals) course.get(goal.id)!.push(balance.get(goal.id)!);
  }
  return course;
}

/**
 * The expected course of every goal. A month's rollover counts for that month. A target date after
 * the last month is estimated by extending the average pace. A goal not reached in the forecast
 * months has no reach month (SPEC 3.5).
 */
export function projectGoals(goals: ProjectedGoal[], months: RolloverMonth[], today: string) {
  const expected = balancesOver(
    goals,
    months.map((month) => month.rolloverCents),
  );
  const low = balancesOver(
    goals,
    months.map((month) => month.lowRolloverCents),
  );
  const high = balancesOver(
    goals,
    months.map((month) => month.highRolloverCents),
  );

  return goals.map((goal) => {
    const course = months.map(({ month }, index) => ({
      month,
      expectedCents: expected.get(goal.id)![index]!,
      lowCents: low.get(goal.id)![index]!,
      highCents: high.get(goal.id)![index]!,
    }));
    const reached = course.find((entry) => entry.expectedCents >= goal.targetCents);

    const last = course.at(-1);
    const pace = last ? (last.expectedCents - goal.currentCents) / course.length : 0;
    const atTarget = course.findLast((entry) => entry.month <= goal.targetMonth);
    let projectedAtTargetDateCents = atTarget?.expectedCents ?? goal.currentCents;
    if (last && goal.targetMonth > last.month) {
      const extra = monthsBetween(last.month, goal.targetMonth);
      projectedAtTargetDateCents = Math.round(last.expectedCents + pace * extra);
    }

    const projectedReachMonth =
      goal.currentCents >= goal.targetCents ? today : (reached?.month ?? null);
    return { id: goal.id, months: course, projectedAtTargetDateCents, projectedReachMonth };
  });
}

export type GoalStatus = "ON_TRACK" | "TIGHT" | "LATE";

/** A goal reached at most this many months after its target date is tight, later it is late. */
const TIGHT_MONTHS = 2;

/**
 * The status follows the month in which the goal is reached, as in the mockups: in time is on
 * track, a little later is tight, much later or not within the forecast is late.
 */
export function goalStatus(reachMonth: string | null, targetMonth: string): GoalStatus {
  if (reachMonth === null) return "LATE";
  if (reachMonth <= targetMonth) return "ON_TRACK";
  return monthsBetween(targetMonth, reachMonth) <= TIGHT_MONTHS ? "TIGHT" : "LATE";
}
