import {
  addMonths,
  berlinDay,
  dayInMonth,
  dayOfMonth,
  dayRange,
  daysInMonth,
  elapsedDays,
  monthOf,
  monthRange,
  monthsUpTo,
} from "@/lib/dates";
import { prisma } from "@/server/db";
import {
  cumulativeByDay,
  dailyPace,
  monthTotals,
  percentDelta,
  projectMonthEnd,
  sparkline,
} from "@/server/domain/analytics";
import { utilizationPct } from "@/server/domain/budget";
import { occurrences } from "@/server/domain/recurrence";
import { closeDueMonthsForUser } from "@/server/jobs/month-close";
import { budgetTotals, expensesByDay, monthlySums } from "./analytics";
import { getBudgetMonth } from "./budgets";
import { listTransactions } from "./transactions";

const SPARKLINE_MONTHS = 12;
const PACE_MONTHS = 3;

/** Variable spending per day over the last closed months; without any, the running month's. */
async function dailyPaceBefore(userId: string, month: string, now: Date) {
  const months = monthsUpTo(addMonths(month, -1), PACE_MONTHS);
  const rows = await prisma.transaction.groupBy({
    by: ["month"],
    where: {
      userId,
      type: "EXPENSE",
      recurringRuleId: null,
      month: { in: [...months, month] },
    },
    _sum: { amountCents: true },
  });
  const variable = new Map(rows.map((row) => [row.month, row._sum.amountCents ?? 0]));

  const closed = months
    .filter((candidate) => variable.has(candidate))
    .map((candidate) => ({
      variableCents: variable.get(candidate)!,
      days: daysInMonth(candidate),
    }));
  if (closed.length > 0) return dailyPace(closed);
  return dailyPace([{ variableCents: variable.get(month) ?? 0, days: elapsedDays(month, now) }]);
}

/** Expense rules still due in this month after today. */
async function openFixCosts(userId: string, month: string, today: number) {
  if (today >= daysInMonth(month)) return 0;

  const [start, end] = monthRange(month);
  const lastMoment = new Date(end.getTime() - 1);
  const rules = await prisma.recurringRule.findMany({
    where: { userId, type: "EXPENSE", pausedAt: null, startDate: { lt: end } },
  });
  return rules.reduce((sum, rule) => {
    const open = occurrences(rule, start, lastMoment).filter((date) => dayOfMonth(date) > today);
    return sum + open.length * rule.amountCents;
  }, 0);
}

/** The savings goal with the highest share, with its balance and last rollover. */
async function mainGoal(userId: string) {
  const goal = await prisma.savingsGoal.findFirst({
    where: { userId, archivedAt: null },
    orderBy: [{ sharePct: "desc" }, { createdAt: "asc" }],
  });
  if (!goal) return null;

  const [balance, lastTransfer] = await Promise.all([
    prisma.savingsTransfer.aggregate({
      where: { goalId: goal.id },
      _sum: { amountCents: true },
    }),
    prisma.savingsTransfer.findFirst({
      where: { goalId: goal.id, source: "ROLLOVER" },
      orderBy: { month: "desc" },
    }),
  ]);
  return {
    id: goal.id,
    name: goal.name,
    currentCents: balance._sum.amountCents ?? 0,
    targetCents: goal.targetCents,
    targetDate: berlinDay(goal.targetDate),
    // Comes with the forecast in step 10.
    projectedReachMonth: null,
    lastTransferCents: lastTransfer?.amountCents ?? 0,
  };
}

export async function getDashboard(userId: string, month: string, now = new Date()) {
  // Keeps the figures right even if the nightly jobs did not run.
  await closeDueMonthsForUser(userId, now);

  const today = elapsedDays(month, now);
  const days = daysInMonth(month);
  const previousMonth = addMonths(month, -1);
  const sparkMonths = monthsUpTo(month, SPARKLINE_MONTHS);

  const [sums, budgets, expenses, budgetView, recent, goal, firstDayFix, dailyPaceCents, openFix] =
    await Promise.all([
      monthlySums(userId, [...new Set([...sparkMonths, previousMonth])]),
      budgetTotals(userId, [month]),
      expensesByDay(userId, month, { variableOnly: false }),
      getBudgetMonth(userId, month),
      listTransactions(userId, { month, limit: 6 }),
      mainGoal(userId),
      firstDayFixCosts(userId, month),
      dailyPaceBefore(userId, month, now),
      openFixCosts(userId, month, today),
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
    budgets.get(month) ?? 0,
  );
  const cumulative = cumulativeByDay(expenses, today);
  const projection = projectMonthEnd({
    cumulativeToday: cumulative.at(-1) ?? 0,
    openFixCents: openFix,
    remainingDays: days - today,
    dailyPaceCents,
    budgetCents: totals.budgetCents,
  });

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
      cumulative,
      planStartCents: firstDayFix,
      ...projection,
      dailyPaceCents,
    },
    categories: budgetView.categories.map(({ budgetSharePct: _budgetSharePct, ...category }) => ({
      ...category,
      sharePct: utilizationPct(category.spentCents, totals.expenseCents),
    })),
    recent: recent.items,
    goal,
    // Filled from step 11 on.
    alerts: [],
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
