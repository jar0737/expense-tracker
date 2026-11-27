import type { Prisma } from "@/generated/prisma/client";
import { addMonths, isClosedMonth, monthOf } from "@/lib/dates";
import { prisma } from "@/server/db";
import { computeRollover, distribute } from "@/server/domain/rollover";
import { materializeDueForUser } from "@/server/jobs/recurring";
import { budgetTotals, monthlySums } from "@/server/services/analytics";
import { activeGoalsWithBalance } from "@/server/services/goal-balances";
import { lockUser } from "@/server/services/user-lock";
import { logger } from "@/server/log";
import { currentTime } from "@/lib/clock";

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

async function writeClose(tx: Prisma.TransactionClient, userId: string, month: string) {
  // Balances and shares must not move between reading them and handing out the rollover.
  await lockUser(tx, userId);
  const sums = await monthlySums(userId, [month], tx);
  const budgets = await budgetTotals(userId, [month], tx);
  const goals = await activeGoalsWithBalance(userId, tx);

  const { incomeCents = 0, expenseCents = 0 } = sums.get(month) ?? {};
  const budgetCents = budgets.get(month) ?? 0;
  // A month nobody kept books for says nothing about what was saved.
  const rolloverCents = sums.has(month) ? computeRollover(budgetCents, expenseCents) : 0;

  const close = await tx.monthClose.create({
    data: { userId, month, budgetCents, expenseCents, incomeCents, rolloverCents },
  });
  await tx.savingsTransfer.createMany({
    data: distribute(rolloverCents, goals).map(({ goalId, amountCents }) => ({
      goalId,
      amountCents,
      month,
      monthCloseId: close.id,
      source: "ROLLOVER" as const,
    })),
  });
}

/**
 * Closes one month and hands its rollover to the goals, all or nothing. Returns false when the
 * month was closed already: the unique index on (user, month) decides, also between parallel runs.
 */
export async function closeMonth(userId: string, month: string): Promise<boolean> {
  try {
    await prisma.$transaction((tx) => writeClose(tx, userId, month));
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

/** The finished months since the first booking that have no close yet, oldest first. */
async function dueMonths(userId: string, now: Date): Promise<string[]> {
  const first = await prisma.transaction.findFirst({
    where: { userId },
    orderBy: { month: "asc" },
    select: { month: true },
  });
  if (!first) return [];

  const closes = await prisma.monthClose.findMany({ where: { userId }, select: { month: true } });
  const closed = new Set(closes.map((close) => close.month));
  const due: string[] = [];
  for (let month = first.month; isClosedMonth(month, now); month = addMonths(month, 1)) {
    if (!closed.has(month)) due.push(month);
  }
  return due;
}

/** Creates due recurring bookings, then closes every finished month. Returns how many it closed. */
export async function closeDueMonthsForUser(userId: string, now = currentTime()): Promise<number> {
  await materializeDueForUser(userId, now);
  const due = await dueMonths(userId, now);
  if (due.length === 0) return 0;

  // A rule still due means its booking failed. A close is final, so it waits for complete sums.
  const overdue = await prisma.recurringRule.findFirst({
    where: { userId, pausedAt: null, nextRunDate: { lte: now } },
    orderBy: { nextRunDate: "asc" },
    select: { nextRunDate: true },
  });
  const incompleteFrom = overdue && monthOf(overdue.nextRunDate);

  let closed = 0;
  for (const month of due) {
    if (incompleteFrom && month >= incompleteFrom) break;
    if (await closeMonth(userId, month)) closed += 1;
  }
  return closed;
}

export async function closeDueMonths(now = currentTime()): Promise<number> {
  const users = await prisma.user.findMany({ select: { id: true }, orderBy: { id: "asc" } });

  let closed = 0;
  for (const { id } of users) {
    try {
      closed += await closeDueMonthsForUser(id, now);
    } catch (error) {
      // One broken account must not stop the others. Only the name: messages can hold user data.
      logger.error({ err: error }, "month close failed");
    }
  }
  return closed;
}
