import type { RecurringRule } from "@/generated/prisma/client";
import { endOfBerlinDay, monthOf } from "@/lib/dates";
import { prisma } from "@/server/db";
import { nextOccurrenceAfter, occurrences } from "@/server/domain/recurrence";
import { afterTransactionWrite } from "@/server/services/transactions";
import { logger } from "@/server/log";
import { currentTime } from "@/lib/clock";

/**
 * Creates the bookings a rule owes up to the end of today and moves its next date on.
 * Safe to run in parallel: the unique index on (rule, date) drops a second copy.
 */
export async function materializeRule(rule: RecurringRule, now: Date): Promise<number> {
  const endOfToday = endOfBerlinDay(now);
  const lastMoment = new Date(endOfToday.getTime() - 1);
  let created = 0;

  for (const bookedAt of occurrences(rule, rule.nextRunDate, lastMoment)) {
    const rows = await prisma.transaction.createManyAndReturn({
      data: {
        userId: rule.userId,
        type: rule.type,
        amountCents: rule.amountCents,
        description: rule.description,
        categoryId: rule.categoryId,
        recurringRuleId: rule.id,
        bookedAt,
        month: monthOf(bookedAt),
      },
      skipDuplicates: true,
    });
    for (const row of rows) {
      created += 1;
      await afterTransactionWrite(rule.userId, [row], now);
    }
  }

  await prisma.recurringRule.update({
    where: { id: rule.id },
    data: { nextRunDate: nextOccurrenceAfter(rule, lastMoment) },
  });
  return created;
}

async function materializeWhere(userId: string | undefined, now: Date): Promise<number> {
  const rules = await prisma.recurringRule.findMany({
    where: { userId, pausedAt: null, nextRunDate: { lt: endOfBerlinDay(now) } },
    orderBy: { nextRunDate: "asc" },
  });

  let created = 0;
  for (const rule of rules) {
    try {
      created += await materializeRule(rule, now);
    } catch (error) {
      // One broken rule must not stop the others. Only the name: messages can contain user data.
      logger.error({ err: error }, "recurring rule failed");
    }
  }
  return created;
}

export function materializeDue(now = currentTime()): Promise<number> {
  return materializeWhere(undefined, now);
}

export function materializeDueForUser(userId: string, now = currentTime()): Promise<number> {
  return materializeWhere(userId, now);
}
