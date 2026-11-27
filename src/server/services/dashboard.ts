import {
  addMonths,
  berlinDay,
  dayInMonth,
  dayRange,
  daysInMonth,
  elapsedDays,
  monthOf,
  monthsUpTo,
} from "@/lib/dates";
import { prisma } from "@/server/db";
import { monthTotals, percentDelta, sparkline } from "@/server/domain/analytics";
import { utilizationPct } from "@/server/domain/budget";
import { closeDueMonthsForUser } from "@/server/jobs/month-close";
import { openAlertsFor } from "./alerts";
import { monthlySums } from "./analytics";
import { getBudgetMonth } from "./budgets";
import { goalProjections } from "./forecast";
import { activeGoalsWithBalance } from "./goal-balances";
import { projectMonth } from "./month-projection";
import { listTransactions } from "./transactions";
import { currentTime } from "@/lib/clock";

const SPARKLINE_MONTHS = 12;

/** The savings goal with the highest share, with its balance, last rollover and projection. */
async function mainGoal(userId: string, now: Date) {
  const goals = await activeGoalsWithBalance(userId);
  const goal = goals.toSorted((a, b) => b.sharePct - a.sharePct)[0];
  if (!goal) return null;

  const [projectionOf, lastTransfer] = await Promise.all([
    goalProjections(userId, goals, now),
    prisma.savingsTransfer.findFirst({
      where: { goalId: goal.id, source: "ROLLOVER" },
      orderBy: { month: "desc" },
    }),
  ]);
  return {
    id: goal.id,
    name: goal.name,
    currentCents: goal.currentCents,
    targetCents: goal.targetCents,
    targetDate: berlinDay(goal.targetDate),
    projectedReachMonth: projectionOf(goal.id).projectedReachMonth,
    lastTransferCents: lastTransfer?.amountCents ?? 0,
  };
}

export async function getDashboard(userId: string, month: string, now = currentTime()) {
  // Keeps the figures right even if the nightly jobs did not run.
  await closeDueMonthsForUser(userId, now);

  const today = elapsedDays(month, now);
  const days = daysInMonth(month);
  const previousMonth = addMonths(month, -1);
  const sparkMonths = monthsUpTo(month, SPARKLINE_MONTHS);

  const [sums, projection, budgetView, recent, goal, planStartCents] = await Promise.all([
    monthlySums(userId, [...new Set([...sparkMonths, previousMonth])]),
    projectMonth(userId, month, now),
    getBudgetMonth(userId, month),
    listTransactions(userId, { month, limit: 6 }),
    mainGoal(userId, now),
    firstDayFixCosts(userId, month),
  ]);

  const sumsOf = (of: string) => sums.get(of) ?? { incomeCents: 0, expenseCents: 0 };
  const balanceOf = (of: string) => sumsOf(of).incomeCents - sumsOf(of).expenseCents;
  const current = sumsOf(month);
  const previous = sumsOf(previousMonth);

  const totals = monthTotals(
    [
      { type: "INCOME", amountCents: current.incomeCents },
      { type: "EXPENSE", amountCents: current.expenseCents },
    ],
    projection.budgetCents,
  );
  return {
    month,
    today: dayInMonth(month, Math.max(today, 1)),
    isCurrent: month === monthOf(now),
    daysInMonth: days,
    totals,
    deltas: {
      incomePct: percentDelta(current.incomeCents, previous.incomeCents),
      expensePct: percentDelta(current.expenseCents, previous.expenseCents),
      balancePct: percentDelta(balanceOf(month), balanceOf(previousMonth)),
    },
    sparklines: {
      income: sparkline(sparkMonths.map((of) => sumsOf(of).incomeCents)),
      expense: sparkline(sparkMonths.map((of) => sumsOf(of).expenseCents)),
      balance: sparkline(sparkMonths.map(balanceOf)),
    },
    burn: {
      cumulative: projection.cumulative,
      planStartCents,
      projectedEndCents: projection.projectedEndCents,
      projectedOverCents: projection.projectedOverCents,
      dailyPaceCents: projection.dailyPaceCents,
    },
    categories: budgetView.categories.map(({ budgetSharePct: _budgetSharePct, ...category }) => ({
      ...category,
      sharePct: utilizationPct(category.spentCents, totals.expenseCents),
    })),
    recent: recent.items,
    goal,
    alerts: await openAlertsFor(userId, month),
  };
}

/** The fixed costs booked on day 1: where the planned pace starts. */
async function firstDayFixCosts(userId: string, month: string) {
  const [start, dayEnd] = dayRange(dayInMonth(month, 1));
  const result = await prisma.transaction.aggregate({
    where: {
      userId,
      month,
      type: "EXPENSE",
      recurringRuleId: { not: null },
      bookedAt: { gte: start, lt: dayEnd },
    },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents ?? 0;
}
