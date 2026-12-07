import { addMonths, berlinDay, monthOf, monthsUpTo } from "@/lib/dates";
import { prisma } from "@/server/db";
import { budgetForMonth } from "@/server/domain/budget";
import {
  forecastCategories,
  forecastMonths,
  goalStatus,
  projectGoals,
  type ForecastInput,
  type RolloverMonth,
} from "@/server/domain/forecast";
import { computeRollover } from "@/server/domain/rollover";
import { activeGoalsWithBalance, type GoalWithBalance } from "./goal-balances";
import { projectMonth } from "./month-projection";
import { currentTime } from "@/lib/clock";

export const HISTORY_MONTHS = 6;
const GOAL_HORIZON = 12;

export const FORECAST_DISCLAIMER =
  "Hochrechnung aus deinen bisherigen Buchungen, keine Finanzberatung.";

/** The last closed months that have bookings, oldest first. Empty months say nothing. */
export async function closedMonthsWithData(userId: string, now: Date): Promise<string[]> {
  const rows = await prisma.transaction.groupBy({
    by: ["month"],
    where: {
      userId,
      month: { in: monthsUpTo(addMonths(monthOf(now), -1), HISTORY_MONTHS) },
    },
    orderBy: { month: "asc" },
  });
  return rows.map((row) => row.month);
}

async function loadInput(userId: string, now: Date) {
  const history = await closedMonthsWithData(userId, now);
  const [rows, rules, budgets] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["categoryId", "month"],
      where: { userId, type: "EXPENSE", recurringRuleId: null, month: { in: history } },
      _sum: { amountCents: true },
    }),
    prisma.recurringRule.findMany({ where: { userId, type: "EXPENSE", pausedAt: null } }),
    prisma.categoryBudget.findMany({ where: { category: { userId } } }),
  ]);

  const variable: ForecastInput["variable"] = new Map();
  for (const row of rows) {
    const values = variable.get(row.categoryId) ?? history.map(() => 0);
    values[history.indexOf(row.month)] = row._sum.amountCents ?? 0;
    variable.set(row.categoryId, values);
  }
  return { history, variable, rules, budgets };
}

type LoadedInput = Awaited<ReturnType<typeof loadInput>>;

function monthsAhead(now: Date, count: number): string[] {
  return monthsUpTo(addMonths(monthOf(now), count), count);
}

/** The rollovers to expect: what the running month will leave over, then the forecast months. */
async function expectedRollovers(userId: string, loaded: LoadedInput, now: Date) {
  const current = monthOf(now);
  const { projectedEndCents, budgetCents } = await projectMonth(userId, current, now);
  const running = computeRollover(budgetCents, projectedEndCents);

  const months = forecastMonths({ ...loaded, months: monthsAhead(now, GOAL_HORIZON) });
  return [
    {
      month: current,
      rolloverCents: running,
      lowRolloverCents: running,
      highRolloverCents: running,
    },
    ...months.map((entry): RolloverMonth => ({
      month: entry.month,
      rolloverCents: entry.rolloverCents,
      lowRolloverCents: computeRollover(entry.budgetCents, entry.highCents),
      highRolloverCents: computeRollover(entry.budgetCents, entry.lowCents),
    })),
  ];
}

/** Where every goal is heading. Without any closed month there is nothing to project from. */
async function projectionsFor(
  userId: string,
  goals: GoalWithBalance[],
  loaded: LoadedInput,
  now: Date,
) {
  if (goals.length === 0 || loaded.history.length === 0) return new Map<string, never>();

  const rollovers = await expectedRollovers(userId, loaded, now);
  const projected = projectGoals(
    goals.map((goal) => ({ ...goal, targetMonth: monthOf(goal.targetDate) })),
    rollovers,
    monthOf(now),
  );
  return new Map(
    projected.map((projection, index) => [
      projection.id,
      {
        // The running month only counts towards the balances, it is no forecast month.
        months: projection.months.slice(1),
        projectedAtTargetDateCents: projection.projectedAtTargetDateCents,
        projectedReachMonth: projection.projectedReachMonth,
        status: goalStatus(projection.projectedReachMonth, monthOf(goals[index]!.targetDate)),
      },
    ]),
  );
}

const NO_PROJECTION = {
  months: [],
  projectedAtTargetDateCents: null,
  projectedReachMonth: null,
  status: null,
};

export async function goalProjections(userId: string, goals: GoalWithBalance[], now: Date) {
  if (goals.length === 0) return () => NO_PROJECTION;
  const projections = await projectionsFor(userId, goals, await loadInput(userId, now), now);
  return (goalId: string) => projections.get(goalId) ?? NO_PROJECTION;
}

export async function getForecast(userId: string, count: number, now = currentTime()) {
  const loaded = await loadInput(userId, now);
  const horizon = monthsAhead(now, count);
  const [goals, categories] = await Promise.all([
    activeGoalsWithBalance(userId),
    prisma.category.findMany({
      where: { userId, kind: "EXPENSE" },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, color: true, archivedAt: true },
    }),
  ]);
  const projections = await projectionsFor(userId, goals, loaded, now);

  const months = forecastMonths({ ...loaded, months: horizon });
  const perCategory = forecastCategories({ ...loaded, months: horizon });
  const nextBudgets = budgetForMonth(loaded.budgets, horizon[0]!);
  const expectedTotalCents = months.reduce((sum, entry) => sum + entry.expectedCents, 0);

  const goalViews = goals.map((goal) => {
    const projection = projections.get(goal.id) ?? NO_PROJECTION;
    return {
      id: goal.id,
      name: goal.name,
      targetCents: goal.targetCents,
      targetDate: berlinDay(goal.targetDate),
      currentCents: goal.currentCents,
      ...projection,
      months: projection.months.slice(0, count),
    };
  });

  return {
    basedOnMonths: loaded.history.length,
    months,
    summary: {
      expectedTotalCents,
      averageExpectedCents: Math.round(expectedTotalCents / count),
      overMonths: months.filter((entry) => entry.over).map((entry) => entry.month),
      savingsTodayCents: goals.reduce((sum, goal) => sum + goal.currentCents, 0),
      savingsEndCents:
        loaded.history.length === 0
          ? null
          : goalViews.reduce((sum, goal) => sum + (goal.months.at(-1)?.expectedCents ?? 0), 0),
    },
    categories: categories
      .map(({ archivedAt, ...category }) => {
        const budgetCents = nextBudgets.get(category.id) ?? 0;
        const range = perCategory.get(category.id) ?? {
          expectedCents: 0,
          lowCents: 0,
          highCents: 0,
        };
        return {
          ...category,
          archived: archivedAt !== null,
          budgetCents,
          ...range,
          differenceCents: range.expectedCents - budgetCents,
        };
      })
      .filter((category) => !category.archived || category.expectedCents > 0)
      .map(({ archived: _archived, ...category }) => category),
    goals: goalViews,
    disclaimer: FORECAST_DISCLAIMER,
  };
}
