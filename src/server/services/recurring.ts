import type { Frequency, Prisma, TransactionType } from "@/generated/prisma/client";
import { addMonths, berlinDay, endOfBerlinDay, monthOf, parseBookingDate } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { prisma } from "@/server/db";
import { nextOccurrenceAfter } from "@/server/domain/recurrence";
import { materializeRule } from "@/server/jobs/recurring";
import { assertUsableCategory } from "./transactions";
import { currentTime } from "@/lib/clock";

const MAX_MONTHS_BACK = 12;

const withCategory = {
  category: { select: { id: true, name: true, color: true } },
} satisfies Prisma.RecurringRuleInclude;

type RuleRow = Prisma.RecurringRuleGetPayload<{ include: typeof withCategory }>;

function toDto(rule: RuleRow) {
  return {
    id: rule.id,
    type: rule.type,
    amountCents: rule.amountCents,
    description: rule.description,
    frequency: rule.frequency,
    startDate: berlinDay(rule.startDate),
    endDate: rule.endDate && berlinDay(rule.endDate),
    nextRunDate: berlinDay(rule.nextRunDate),
    paused: rule.pausedAt !== null,
    category: rule.category,
  };
}

function notFound() {
  return new AppError("NOT_FOUND", 404, "Wiederkehrende Buchung nicht gefunden.");
}

export async function listRecurringRules(userId: string) {
  const rules = await prisma.recurringRule.findMany({
    where: { userId },
    orderBy: [{ nextRunDate: "asc" }, { id: "asc" }],
    include: withCategory,
  });
  return rules.map(toDto);
}

export type RecurringRuleInput = {
  type: TransactionType;
  amountCents: number;
  description: string;
  categoryId: string;
  frequency: Frequency;
  startDate: string;
  endDate?: string | null;
};

/** A start today or in the past creates the bookings it owes right away. */
export async function createRecurringRule(
  userId: string,
  input: RecurringRuleInput,
  now = currentTime(),
) {
  await assertUsableCategory(prisma, userId, input.categoryId, input.type);

  const startDate = parseBookingDate(input.startDate);
  if (monthOf(startDate) < addMonths(monthOf(now), -MAX_MONTHS_BACK)) {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Das Startdatum darf höchstens 12 Monate zurückliegen.",
    );
  }
  const endDate = input.endDate ? parseBookingDate(input.endDate) : null;
  if (endDate && endDate < startDate) {
    throw new AppError("VALIDATION_ERROR", 400, "Das Enddatum liegt vor dem Startdatum.");
  }

  const rule = await prisma.recurringRule.create({
    data: {
      userId,
      type: input.type,
      amountCents: input.amountCents,
      description: input.description,
      categoryId: input.categoryId,
      frequency: input.frequency,
      startDate,
      endDate,
      nextRunDate: startDate,
    },
  });
  if (startDate < endOfBerlinDay(now)) await materializeRule(rule, now);

  return toDto(
    await prisma.recurringRule.findUniqueOrThrow({
      where: { id: rule.id },
      include: withCategory,
    }),
  );
}

export type RecurringRuleUpdate = {
  amountCents?: number;
  description?: string;
  categoryId?: string;
  frequency?: Frequency;
  endDate?: string | null;
  paused?: boolean;
};

/** Changes apply to future bookings only; what was created stays as it is. */
export async function updateRecurringRule(
  userId: string,
  ruleId: string,
  input: RecurringRuleUpdate,
  now = currentTime(),
) {
  const rule = await prisma.recurringRule.findFirst({ where: { id: ruleId, userId } });
  if (!rule) throw notFound();
  if (input.categoryId !== undefined) {
    await assertUsableCategory(prisma, userId, input.categoryId, rule.type);
  }

  const endDate =
    input.endDate === undefined
      ? undefined
      : input.endDate === null
        ? null
        : parseBookingDate(input.endDate);
  if (endDate && endDate < rule.startDate) {
    throw new AppError("VALIDATION_ERROR", 400, "Das Enddatum liegt vor dem Startdatum.");
  }

  const frequency = input.frequency ?? rule.frequency;
  const resumes = input.paused === false && rule.pausedAt !== null;
  // After a pause or a new rhythm the next date comes from today; missed dates are not made up.
  const nextRunDate =
    resumes || frequency !== rule.frequency
      ? nextOccurrenceAfter({ frequency, startDate: rule.startDate }, now)
      : undefined;
  const pausedAt =
    input.paused === undefined ? undefined : input.paused ? (rule.pausedAt ?? now) : null;

  const updated = await prisma.recurringRule.update({
    where: { id: ruleId },
    data: {
      amountCents: input.amountCents,
      description: input.description,
      categoryId: input.categoryId,
      frequency,
      endDate,
      pausedAt,
      nextRunDate,
    },
    include: withCategory,
  });
  return toDto(updated);
}

/** Existing bookings stay and lose only their link to the rule. */
export async function deleteRecurringRule(userId: string, ruleId: string) {
  const { count } = await prisma.recurringRule.deleteMany({ where: { id: ruleId, userId } });
  if (count === 0) throw notFound();
}
