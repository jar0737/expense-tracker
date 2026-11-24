import {
  addMonths,
  dayOfMonth,
  daysInMonth,
  elapsedDays,
  monthRange,
  monthsUpTo,
} from "@/lib/dates";
import { prisma } from "@/server/db";
import { cumulativeByDay, dailyPace, projectMonthEnd } from "@/server/domain/analytics";
import { occurrences } from "@/server/domain/recurrence";
import { budgetTotals, expensesByDay } from "./analytics";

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

/** The course of a month so far and where it will end at the usual pace (SPEC 3.2). */
export async function projectMonth(userId: string, month: string, now: Date) {
  const today = elapsedDays(month, now);
  const [budgets, expenses, dailyPaceCents, openFixCents] = await Promise.all([
    budgetTotals(userId, [month]),
    expensesByDay(userId, month, { variableOnly: false }),
    dailyPaceBefore(userId, month, now),
    openFixCosts(userId, month, today),
  ]);
  const budgetCents = budgets.get(month) ?? 0;
  const cumulative = cumulativeByDay(expenses, today);
  return {
    budgetCents,
    cumulative,
    dailyPaceCents,
    ...projectMonthEnd({
      cumulativeToday: cumulative.at(-1) ?? 0,
      openFixCents,
      remainingDays: daysInMonth(month) - today,
      dailyPaceCents,
      budgetCents,
    }),
  };
}
