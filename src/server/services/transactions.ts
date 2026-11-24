import type { Frequency, Prisma, TransactionType } from "@/generated/prisma/client";
import {
  berlinDay,
  dayOfMonth,
  dayRange,
  daysInMonth,
  elapsedDays,
  isClosedMonth,
  monthOf,
  parseBookingDate,
} from "@/lib/dates";
import { decodeCursor, encodeCursor } from "@/lib/cursor";
import { AppError } from "@/lib/errors";
import { parseEUR } from "@/lib/money";
import { prisma } from "@/server/db";
import { budgetForMonth, categoryStatus, utilizationPct } from "@/server/domain/budget";
import { nextOccurrenceAfter } from "@/server/domain/recurrence";
import {
  createAlerts,
  flaggedTransactionIds,
  type AlertDto,
  type WrittenTransaction,
} from "./alerts";

type Db = Prisma.TransactionClient;

export type TransactionInput = {
  type: TransactionType;
  amountCents: number;
  date: string;
  description: string;
  categoryId: string;
  note?: string | null;
  recurring?: { frequency: Frequency } | null;
};

const withRelations = {
  category: { select: { id: true, name: true, color: true } },
  receipt: { select: { id: true } },
} satisfies Prisma.TransactionInclude;

type TransactionRow = Prisma.TransactionGetPayload<{ include: typeof withRelations }>;

function toDto(row: TransactionRow, flagged: Set<string>) {
  return {
    id: row.id,
    type: row.type,
    amountCents: row.amountCents,
    date: berlinDay(row.bookedAt),
    bookedAt: row.bookedAt.toISOString(),
    month: row.month,
    description: row.description,
    note: row.note,
    category: row.category,
    isRecurring: row.recurringRuleId !== null,
    hasReceipt: row.receipt !== null,
    flagged: flagged.has(row.id),
  };
}

function notFound() {
  return new AppError("NOT_FOUND", 404, "Buchung nicht gefunden.");
}

function wrongKindMessage(type: TransactionType): string {
  return type === "INCOME"
    ? "Diese Kategorie gehört nicht zu Einnahmen."
    : "Diese Kategorie gehört nicht zu Ausgaben.";
}

/** Returns a problem message when the category cannot take this booking, otherwise null. */
async function categoryProblem(
  db: Db,
  userId: string,
  categoryId: string,
  type: TransactionType,
): Promise<{ status: 400 | 404; message: string } | null> {
  const category = await db.category.findFirst({
    where: { id: categoryId, userId, archivedAt: null },
    select: { kind: true },
  });
  if (!category) return { status: 404, message: "Kategorie nicht gefunden." };
  return category.kind === type ? null : { status: 400, message: wrongKindMessage(type) };
}

export async function assertUsableCategory(
  db: Db,
  userId: string,
  categoryId: string,
  type: TransactionType,
) {
  const problem = await categoryProblem(db, userId, categoryId, type);
  if (problem) {
    const code = problem.status === 404 ? "NOT_FOUND" : "VALIDATION_ERROR";
    throw new AppError(code, problem.status, problem.message);
  }
}

/** What a booking did to its category's budget, for the bar in the entry form. */
async function budgetImpact(db: Db, userId: string, categoryId: string, month: string) {
  const [budgets, spent, settings] = await Promise.all([
    db.categoryBudget.findMany({ where: { categoryId, category: { userId } } }),
    db.transaction.aggregate({
      where: { userId, categoryId, month, type: "EXPENSE" },
      _sum: { amountCents: true },
    }),
    db.userSettings.findUnique({ where: { userId } }),
  ]);
  const budgetCents = budgetForMonth(budgets, month).get(categoryId) ?? 0;
  const spentCents = spent._sum.amountCents ?? 0;
  return {
    categoryId,
    spentCents,
    budgetCents,
    utilizationPct: utilizationPct(spentCents, budgetCents),
    status: categoryStatus(spentCents, budgetCents, settings?.warnThresholdPct ?? 80),
  };
}

/** Runs after bookings were saved. They count, even if checking for alerts fails. */
export async function afterTransactionWrite(
  userId: string,
  written: WrittenTransaction[],
  now = new Date(),
): Promise<AlertDto[]> {
  try {
    return await createAlerts(userId, written, now);
  } catch (error) {
    // Only the name: messages from database errors can contain user data.
    console.error("Creating alerts failed:", error instanceof Error ? error.name : typeof error);
    return [];
  }
}

async function insertTransaction(db: Db, userId: string, input: TransactionInput) {
  const bookedAt = parseBookingDate(input.date);
  const rule = input.recurring
    ? await db.recurringRule.create({
        data: {
          userId,
          type: input.type,
          amountCents: input.amountCents,
          description: input.description,
          categoryId: input.categoryId,
          frequency: input.recurring.frequency,
          startDate: bookedAt,
          nextRunDate: nextOccurrenceAfter(
            { frequency: input.recurring.frequency, startDate: bookedAt },
            bookedAt,
          ),
        },
      })
    : null;
  return db.transaction.create({
    data: {
      userId,
      type: input.type,
      amountCents: input.amountCents,
      bookedAt,
      month: monthOf(bookedAt),
      description: input.description,
      note: input.note ?? null,
      categoryId: input.categoryId,
      recurringRuleId: rule?.id ?? null,
    },
    include: withRelations,
  });
}

async function writeResult(userId: string, row: TransactionRow, now: Date) {
  const alerts = await afterTransactionWrite(userId, [row], now);
  return {
    transaction: toDto(row, await flaggedTransactionIds(userId)),
    budgetImpact:
      row.type === "EXPENSE" ? await budgetImpact(prisma, userId, row.categoryId, row.month) : null,
    alerts,
  };
}

export async function createTransaction(userId: string, input: TransactionInput, now = new Date()) {
  await assertUsableCategory(prisma, userId, input.categoryId, input.type);
  const row = await prisma.$transaction((tx) => insertTransaction(tx, userId, input));
  return writeResult(userId, row, now);
}

/** All or nothing. A wrong category answers 400 with index and field of every bad entry. */
export async function createTransactionsBulk(
  userId: string,
  items: TransactionInput[],
  now = new Date(),
) {
  const problems = [];
  for (const [index, item] of items.entries()) {
    const problem = await categoryProblem(prisma, userId, item.categoryId, item.type);
    if (problem) problems.push({ index, field: "categoryId", message: problem.message });
  }
  if (problems.length > 0) throw bulkError(problems);

  const rows = await prisma.$transaction(async (tx) => {
    const created = [];
    for (const item of items) created.push(await insertTransaction(tx, userId, item));
    return created;
  });
  const alerts = await afterTransactionWrite(userId, rows, now);
  const flagged = await flaggedTransactionIds(userId);
  return { count: rows.length, items: rows.map((row) => toDto(row, flagged)), alerts };
}

export function bulkError(items: { index: number; field: string; message: string }[]) {
  return new AppError("VALIDATION_ERROR", 400, "Einige Einträge sind ungültig.", { items });
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  input: Partial<Omit<TransactionInput, "recurring">>,
  now = new Date(),
) {
  const existing = await prisma.transaction.findFirst({ where: { id: transactionId, userId } });
  if (!existing) throw notFound();

  const type = input.type ?? existing.type;
  const categoryId = input.categoryId ?? existing.categoryId;
  if (input.type !== undefined || input.categoryId !== undefined) {
    await assertUsableCategory(prisma, userId, categoryId, type);
  }
  const bookedAt = input.date === undefined ? existing.bookedAt : parseBookingDate(input.date);
  const month = monthOf(bookedAt);

  const row = await prisma.transaction
    .update({
      where: { id: transactionId },
      data: {
        type,
        categoryId,
        bookedAt,
        month,
        amountCents: input.amountCents,
        description: input.description,
        note: input.note,
      },
      include: withRelations,
    })
    .catch((error: unknown) => {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new AppError(
          "CONFLICT",
          409,
          "Für diesen Tag gibt es diese wiederkehrende Buchung schon.",
        );
      }
      throw error;
    });

  const closed = isClosedMonth(existing.month, now) || isClosedMonth(month, now);
  return {
    ...(await writeResult(userId, row, now)),
    ...(closed ? { warning: "MONTH_CLOSED" } : {}),
  };
}

export async function deleteTransaction(
  userId: string,
  transactionId: string,
  now = new Date(),
): Promise<{ warning?: "MONTH_CLOSED" }> {
  const existing = await prisma.transaction.findFirst({ where: { id: transactionId, userId } });
  if (!existing) throw notFound();
  await prisma.transaction.delete({ where: { id: transactionId } });
  return isClosedMonth(existing.month, now) ? { warning: "MONTH_CLOSED" } : {};
}

export type TransactionFilter = {
  month?: string;
  categoryId?: string;
  type?: TransactionType;
  recurring?: boolean;
  q?: string;
  cursor?: string;
  limit: number;
};

function amountFromQuery(q: string): number | null {
  try {
    return parseEUR(q);
  } catch {
    return null;
  }
}

function dayFromQuery(q: string): string | null {
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(q);
  if (!match) return null;
  const day = `${match[3]}-${match[2]!.padStart(2, "0")}-${match[1]!.padStart(2, "0")}`;
  const isRealDay = !Number.isNaN(Date.parse(`${day}T00:00:00Z`));
  return isRealDay ? day : null;
}

function searchConditions(q: string): Prisma.TransactionWhereInput[] {
  const contains = { contains: q, mode: "insensitive" as const };
  const conditions: Prisma.TransactionWhereInput[] = [
    { description: contains },
    { note: contains },
    { category: { name: contains } },
  ];
  const amountCents = amountFromQuery(q);
  if (amountCents !== null && amountCents <= 2_147_483_647) conditions.push({ amountCents });
  const day = dayFromQuery(q);
  if (day) {
    const [start, end] = dayRange(day);
    conditions.push({ bookedAt: { gte: start, lt: end } });
  }
  return conditions;
}

export async function listTransactions(userId: string, filter: TransactionFilter) {
  const after = filter.cursor ? decodeCursor(filter.cursor) : null;
  const q = filter.q?.trim();

  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      month: filter.month,
      categoryId: filter.categoryId,
      type: filter.type,
      ...(filter.recurring === undefined
        ? {}
        : { recurringRuleId: filter.recurring ? { not: null } : null }),
      AND: [
        ...(q ? [{ OR: searchConditions(q) }] : []),
        ...(after
          ? [
              {
                OR: [{ bookedAt: { lt: after.at } }, { bookedAt: after.at, id: { lt: after.id } }],
              },
            ]
          : []),
      ],
    },
    orderBy: [{ bookedAt: "desc" }, { id: "desc" }],
    take: filter.limit + 1,
    include: withRelations,
  });

  const page = rows.slice(0, filter.limit);
  const last = page.at(-1);
  const flagged = await flaggedTransactionIds(userId);
  return {
    items: page.map((row) => toDto(row, flagged)),
    nextCursor:
      rows.length > filter.limit && last ? encodeCursor({ at: last.bookedAt, id: last.id }) : null,
  };
}

/** All bookings of the given months, oldest first. */
export async function listTransactionsOf(userId: string, months: string[]) {
  const rows = await prisma.transaction.findMany({
    where: { userId, month: { in: months } },
    orderBy: [{ bookedAt: "asc" }, { id: "asc" }],
    include: withRelations,
  });
  const flagged = await flaggedTransactionIds(userId);
  return rows.map((row) => toDto(row, flagged));
}

export async function getTransactionSummary(userId: string, month: string, now = new Date()) {
  const rows = await prisma.transaction.findMany({
    where: { userId, month },
    select: { type: true, amountCents: true, bookedAt: true, recurringRuleId: true },
  });

  const expensePerDayCents = new Array<number>(daysInMonth(month)).fill(0);
  let incomeCents = 0;
  let expenseCents = 0;
  let variableCents = 0;
  for (const row of rows) {
    if (row.type === "INCOME") {
      incomeCents += row.amountCents;
      continue;
    }
    expenseCents += row.amountCents;
    expensePerDayCents[dayOfMonth(row.bookedAt) - 1]! += row.amountCents;
    if (row.recurringRuleId === null) variableCents += row.amountCents;
  }

  const days = elapsedDays(month, now);
  return {
    month,
    count: rows.length,
    incomeCents,
    expenseCents,
    balanceCents: incomeCents - expenseCents,
    expensePerDayCents,
    averageDailyVariableCents: days > 0 ? Math.round(variableCents / days) : 0,
  };
}
