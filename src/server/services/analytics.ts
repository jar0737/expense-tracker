import type { Prisma } from "@/generated/prisma/client";
import { addMonths, daysInMonth, elapsedDays, monthOf, monthsUpTo, TIME_ZONE } from "@/lib/dates";
import { prisma } from "@/server/db";
import { categoryChange, weekdayAverages } from "@/server/domain/analytics";
import { budgetForMonth } from "@/server/domain/budget";
import { computeRollover } from "@/server/domain/rollover";
import { currentTime } from "@/lib/clock";

type MonthSums = Map<string, { incomeCents: number; expenseCents: number }>;

export async function monthlySums(
  userId: string,
  months: string[],
  db: Prisma.TransactionClient = prisma,
): Promise<MonthSums> {
  const rows = await db.transaction.groupBy({
    by: ["month", "type"],
    where: { userId, month: { in: months } },
    _sum: { amountCents: true },
  });
  const sums: MonthSums = new Map();
  for (const row of rows) {
    const entry = sums.get(row.month) ?? { incomeCents: 0, expenseCents: 0 };
    const cents = row._sum.amountCents ?? 0;
    if (row.type === "INCOME") entry.incomeCents = cents;
    else entry.expenseCents = cents;
    sums.set(row.month, entry);
  }
  return sums;
}

/** The total budget per month, summed over all categories. */
export async function budgetTotals(
  userId: string,
  months: string[],
  db: Prisma.TransactionClient = prisma,
): Promise<Map<string, number>> {
  const budgets = await db.categoryBudget.findMany({ where: { category: { userId } } });
  return new Map(
    months.map((month) => [
      month,
      [...budgetForMonth(budgets, month).values()].reduce((sum, cents) => sum + cents, 0),
    ]),
  );
}

/** Expenses per day of the month in Berlin time, grouped in SQL. Optionally only variable ones. */
export async function expensesByDay(
  userId: string,
  month: string,
  options: { variableOnly: boolean },
): Promise<{ day: number; amountCents: number }[]> {
  const rows = await prisma.$queryRaw<{ day: number; cents: bigint }[]>`
    SELECT EXTRACT(DAY FROM ("bookedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TIME_ZONE})::int AS day,
           SUM("amountCents")::bigint AS cents
    FROM "Transaction"
    WHERE "userId" = ${userId} AND "month" = ${month} AND "type" = 'EXPENSE'
      AND (${options.variableOnly} = false OR "recurringRuleId" IS NULL)
    GROUP BY 1
  `;
  return rows.map(({ day, cents }) => ({ day, amountCents: Number(cents) }));
}

/** The monthly series, starting with the first month that has bookings. */
export async function getMonthSeries(userId: string, count: number, now = currentTime()) {
  const currentMonth = monthOf(now);
  const first = await prisma.transaction.findFirst({
    where: { userId },
    orderBy: { month: "asc" },
    select: { month: true },
  });
  const months = monthsUpTo(currentMonth, count).filter(
    (month) => first !== null && month >= first.month,
  );

  const [sums, budgets, closes] = await Promise.all([
    monthlySums(userId, months),
    budgetTotals(userId, months),
    prisma.monthClose.findMany({
      where: { userId, month: { in: months } },
      select: { month: true, rolloverCents: true },
    }),
  ]);
  const closedRollover = new Map(closes.map((close) => [close.month, close.rolloverCents]));

  const series = months.map((month) => {
    const { incomeCents = 0, expenseCents = 0 } = sums.get(month) ?? {};
    const budgetCents = budgets.get(month) ?? 0;
    const isCurrent = month === currentMonth;
    return {
      month,
      isCurrent,
      hasData: sums.has(month),
      incomeCents,
      expenseCents,
      budgetCents,
      balanceCents: incomeCents - expenseCents,
      // The running month has no rollover yet, and a month without bookings hands nothing over.
      rolloverCents: isCurrent
        ? null
        : (closedRollover.get(month) ??
          (sums.has(month) ? computeRollover(budgetCents, expenseCents) : 0)),
    };
  });

  const closed = series.filter((entry) => !entry.isCurrent && entry.hasData);
  const expensiest = closed.reduce<(typeof closed)[number] | null>(
    (highest, entry) => (!highest || entry.expenseCents > highest.expenseCents ? entry : highest),
    null,
  );
  return {
    requestedCount: count,
    availableCount: series.length,
    months: series,
    averageExpenseCents:
      closed.length > 0
        ? Math.round(closed.reduce((sum, entry) => sum + entry.expenseCents, 0) / closed.length)
        : 0,
    highestExpenseMonth: expensiest && {
      month: expensiest.month,
      expenseCents: expensiest.expenseCents,
    },
    rolloverTotalCents: closed.reduce((sum, entry) => sum + (entry.rolloverCents ?? 0), 0),
  };
}

function dailyArray(month: string, expenses: { day: number; amountCents: number }[]): number[] {
  const values = new Array<number>(daysInMonth(month)).fill(0);
  for (const { day, amountCents } of expenses) values[day - 1] = amountCents;
  return values;
}

/** Expenses per day without fixed costs (calendar view). */
export async function getDailyVariable(userId: string, month: string) {
  const expenses = await expensesByDay(userId, month, { variableOnly: true });
  const days = dailyArray(month, expenses);
  return { month, days, totalCents: days.reduce((sum, cents) => sum + cents, 0) };
}

/** Average per weekday without fixed costs, counting only days that have begun. */
export async function getWeekdayAverages(userId: string, month: string, now = currentTime()) {
  const expenses = await expensesByDay(userId, month, { variableOnly: true });
  const started = dailyArray(month, expenses).slice(0, elapsedDays(month, now));
  return { month, weekdays: weekdayAverages(started, month) };
}

/** Change per expense category against the month before (US-39). */
export async function getCategoryChange(userId: string, month: string) {
  const previousMonth = addMonths(month, -1);
  const [categories, rows] = await Promise.all([
    prisma.category.findMany({
      where: { userId, kind: "EXPENSE" },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, color: true, archivedAt: true },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId", "month"],
      where: { userId, type: "EXPENSE", month: { in: [month, previousMonth] } },
      _sum: { amountCents: true },
    }),
  ]);
  const spent = (categoryId: string, inMonth: string) =>
    rows.find((row) => row.categoryId === categoryId && row.month === inMonth)?._sum.amountCents ??
    0;

  return {
    month,
    previousMonth,
    categories: categories
      .map(({ archivedAt, ...category }) => {
        const currentCents = spent(category.id, month);
        const previousCents = spent(category.id, previousMonth);
        return {
          ...category,
          archived: archivedAt !== null,
          currentCents,
          previousCents,
          changePct: categoryChange(currentCents, previousCents),
        };
      })
      .filter((row) => !row.archived || row.currentCents > 0 || row.previousCents > 0)
      .map(({ archived: _archived, ...row }) => row),
  };
}
