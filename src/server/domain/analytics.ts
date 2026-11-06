import { utilizationPct } from "./budget";
import { daysInMonth, weekdayIndex } from "@/lib/dates";

type TypedAmount = { type: "EXPENSE" | "INCOME"; amountCents: number };

export function monthTotals(transactions: TypedAmount[], budgetCents: number) {
  const sumOf = (type: TypedAmount["type"]) =>
    transactions
      .filter((transaction) => transaction.type === type)
      .reduce((sum, transaction) => sum + transaction.amountCents, 0);
  const incomeCents = sumOf("INCOME");
  const expenseCents = sumOf("EXPENSE");
  return {
    incomeCents,
    expenseCents,
    budgetCents,
    remainingCents: budgetCents - expenseCents,
    utilizationPct: utilizationPct(expenseCents, budgetCents),
  };
}

/** The running expense total per day, from day 1 up to and including `today`. */
export function cumulativeByDay(
  expenses: { day: number; amountCents: number }[],
  today: number,
): number[] {
  const perDay = new Array<number>(today).fill(0);
  for (const { day, amountCents } of expenses) {
    if (day <= today) perDay[day - 1]! += amountCents;
  }
  let total = 0;
  return perDay.map((cents) => (total += cents));
}

/** The planned pace: a straight line from the fixed costs on day 1 to the budget on the last day. */
export function planLine(fixCents: number, budgetCents: number, days: number): number[] {
  if (days === 1) return [budgetCents];
  return Array.from({ length: days }, (_, index) =>
    Math.round(fixCents + ((budgetCents - fixCents) * index) / (days - 1)),
  );
}

export function projectMonthEnd(input: {
  cumulativeToday: number;
  openFixCents: number;
  remainingDays: number;
  dailyPaceCents: number;
  budgetCents: number;
}) {
  const projectedEndCents =
    input.cumulativeToday + input.openFixCents + input.remainingDays * input.dailyPaceCents;
  return {
    projectedEndCents,
    projectedOverCents: Math.max(0, projectedEndCents - input.budgetCents),
  };
}

/** Variable spending per day over the given periods, weighted by their length. */
export function dailyPace(periods: { variableCents: number; days: number }[]): number {
  const days = periods.reduce((sum, period) => sum + period.days, 0);
  if (days === 0) return 0;
  return Math.round(periods.reduce((sum, period) => sum + period.variableCents, 0) / days);
}

/**
 * Average per weekday, Monday first. `dailyValues` starts at day 1 and may end early for a running
 * month, so days still to come do not pull the average down.
 */
export function weekdayAverages(dailyValues: number[], month: string) {
  if (dailyValues.length > daysInMonth(month)) {
    throw new RangeError("More daily values than days in the month");
  }
  const totals = new Array<number>(7).fill(0);
  const counts = new Array<number>(7).fill(0);
  dailyValues.forEach((cents, index) => {
    const weekday = weekdayIndex(month, index + 1);
    totals[weekday]! += cents;
    counts[weekday]! += 1;
  });
  return ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((weekday, index) => ({
    weekday,
    totalCents: totals[index]!,
    dayCount: counts[index]!,
    averageCents: counts[index]! > 0 ? Math.round(totals[index]! / counts[index]!) : 0,
  }));
}

/** Change in whole percent. Without a previous value there is nothing to compare: null. */
export function categoryChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100) || 0;
}

/** Change with one decimal against a previous value that may be negative, as a balance can be. */
export function percentDelta(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10 || 0;
}

/** Passes the monthly values through as they are; no smoothing. */
export function sparkline(values: number[]): number[] {
  return [...values];
}
