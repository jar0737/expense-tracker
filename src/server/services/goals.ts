import type { Prisma } from "@/generated/prisma/client";
import { addMonths, atBerlinTime, berlinDay, monthOf, monthsUpTo } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { prisma } from "@/server/db";
import { utilizationPct } from "@/server/domain/budget";
import { scaleShares, sharesWithNewGoal } from "@/server/domain/shares";

type Db = Prisma.TransactionClient;

const MAX_ACTIVE_GOALS = 20;

/** Serializes everything that reads and rewrites a user's shares or balances. */
export async function lockGoals(tx: Db, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
}

/** The goals that take part in rollovers, oldest first, with their balance. */
export async function activeGoalsWithBalance(userId: string, db: Db = prisma) {
  const goals = await db.savingsGoal.findMany({
    where: { userId, archivedAt: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const balances = await db.savingsTransfer.groupBy({
    by: ["goalId"],
    where: { goalId: { in: goals.map((goal) => goal.id) } },
    _sum: { amountCents: true },
  });
  const balanceOf = new Map(balances.map((row) => [row.goalId, row._sum.amountCents ?? 0]));
  return goals.map((goal) => ({ ...goal, currentCents: balanceOf.get(goal.id) ?? 0 }));
}

type GoalRow = Awaited<ReturnType<typeof activeGoalsWithBalance>>[number];

function toDto(goal: GoalRow) {
  return {
    id: goal.id,
    name: goal.name,
    targetCents: goal.targetCents,
    targetDate: berlinDay(goal.targetDate),
    sharePct: goal.sharePct,
    currentCents: goal.currentCents,
    pct: utilizationPct(goal.currentCents, goal.targetCents),
    // These come with the forecast in step 10.
    projectedAtTargetDateCents: null,
    projectedReachMonth: null,
    status: null,
  };
}

function notFound() {
  return new AppError("NOT_FOUND", 404, "Sparziel nicht gefunden.");
}

export async function listGoals(userId: string) {
  const goals = await activeGoalsWithBalance(userId);
  return {
    items: goals.map(toDto),
    nextCursor: null,
    totalCents: goals.reduce((sum, goal) => sum + goal.currentCents, 0),
  };
}

async function goalDto(userId: string, goalId: string) {
  const goal = (await activeGoalsWithBalance(userId)).find(({ id }) => id === goalId);
  if (!goal) throw notFound();
  return toDto(goal);
}

async function writeShares(tx: Db, shares: { id: string; sharePct: number }[]) {
  for (const { id, sharePct } of shares) {
    await tx.savingsGoal.update({ where: { id }, data: { sharePct } });
  }
}

export type GoalInput = {
  name: string;
  targetCents: number;
  targetDate: string;
  startCents?: number;
};

function assertFutureTarget(targetDate: string, now: Date) {
  if (targetDate <= berlinDay(now)) {
    throw new AppError("VALIDATION_ERROR", 400, "Das Zieldatum muss in der Zukunft liegen.");
  }
}

/** A new goal takes an even part of the rollovers; the others shrink in proportion. */
export async function createGoal(userId: string, input: GoalInput, now = new Date()) {
  assertFutureTarget(input.targetDate, now);

  const id = await prisma.$transaction(async (tx) => {
    await lockGoals(tx, userId);
    const goals = await activeGoalsWithBalance(userId, tx);
    if (goals.length >= MAX_ACTIVE_GOALS) {
      throw new AppError(
        "CONFLICT",
        409,
        `Du kannst höchstens ${MAX_ACTIVE_GOALS} Sparziele gleichzeitig haben.`,
      );
    }
    const shares = sharesWithNewGoal(goals.map((goal) => goal.sharePct));
    await writeShares(
      tx,
      goals.map((goal, index) => ({ id: goal.id, sharePct: shares.existing[index]! })),
    );
    const goal = await tx.savingsGoal.create({
      data: {
        userId,
        name: input.name,
        targetCents: input.targetCents,
        targetDate: atBerlinTime(input.targetDate),
        sharePct: shares.added,
        transfers: input.startCents
          ? {
              create: { month: monthOf(now), amountCents: input.startCents, source: "START" },
            }
          : undefined,
      },
    });
    return goal.id;
  });
  return goalDto(userId, id);
}

export type GoalUpdate = { name?: string; targetCents?: number; targetDate?: string };

export async function updateGoal(
  userId: string,
  goalId: string,
  input: GoalUpdate,
  now = new Date(),
) {
  if (input.targetDate !== undefined) assertFutureTarget(input.targetDate, now);
  const { count } = await prisma.savingsGoal.updateMany({
    where: { id: goalId, userId, archivedAt: null },
    data: {
      name: input.name,
      targetCents: input.targetCents,
      targetDate: input.targetDate === undefined ? undefined : atBerlinTime(input.targetDate),
    },
  });
  if (count === 0) throw notFound();
  return goalDto(userId, goalId);
}

/** Keeps the goal and its transfers for the history and passes its share on to the others. */
export async function archiveGoal(userId: string, goalId: string, now = new Date()) {
  await prisma.$transaction(async (tx) => {
    await lockGoals(tx, userId);
    const goals = await activeGoalsWithBalance(userId, tx);
    if (!goals.some((goal) => goal.id === goalId)) throw notFound();

    const rest = goals.filter((goal) => goal.id !== goalId);
    const shares = scaleShares(
      rest.map((goal) => goal.sharePct),
      100,
    );
    await tx.savingsGoal.update({
      where: { id: goalId },
      data: { archivedAt: now, sharePct: 0 },
    });
    await writeShares(
      tx,
      rest.map((goal, index) => ({ id: goal.id, sharePct: shares[index]! })),
    );
  });
}

/** Sets the shares of all active goals at once. They have to add up to 100. */
export async function setShares(userId: string, shares: { goalId: string; sharePct: number }[]) {
  await prisma.$transaction(async (tx) => {
    await lockGoals(tx, userId);
    const active = new Set((await activeGoalsWithBalance(userId, tx)).map((goal) => goal.id));
    const given = new Set(shares.map((share) => share.goalId));

    if ([...given].some((id) => !active.has(id))) throw notFound();
    if (given.size !== shares.length || given.size !== active.size) {
      throw new AppError("VALIDATION_ERROR", 400, "Gib für jedes aktive Sparziel einen Anteil an.");
    }
    if (shares.reduce((sum, share) => sum + share.sharePct, 0) !== 100) {
      throw new AppError("VALIDATION_ERROR", 400, "Die Anteile müssen zusammen 100 % ergeben.");
    }
    await writeShares(
      tx,
      shares.map(({ goalId, sharePct }) => ({ id: goalId, sharePct })),
    );
  });
  return listGoals(userId);
}

type CloseSums = {
  budgetCents: number;
  expenseCents: number;
  incomeCents: number;
  rolloverCents: number;
};

/** Why a closed month handed nothing to the goals; null when it did. */
function emptyReason(close: CloseSums, transferCount: number) {
  if (transferCount > 0) return null;
  if (close.rolloverCents > 0) return "NO_OPEN_GOAL";
  if (close.incomeCents === 0 && close.expenseCents === 0) return "NO_BOOKINGS";
  return close.expenseCents > close.budgetCents ? "OVER_BUDGET" : "NOTHING_LEFT";
}

/** Rollovers per closed month and goal, oldest first, months without a transfer included. */
export async function getTransfers(userId: string, count: number, now = new Date()) {
  const closes = await prisma.monthClose.findMany({
    where: { userId, month: { in: monthsUpTo(addMonths(monthOf(now), -1), count) } },
    orderBy: { month: "asc" },
    include: {
      transfers: {
        select: { amountCents: true, goal: { select: { id: true, name: true } } },
        orderBy: { amountCents: "desc" },
      },
    },
  });
  return {
    months: closes.map((close) => ({
      month: close.month,
      rolloverCents: close.rolloverCents,
      reason: emptyReason(close, close.transfers.length),
      goals: close.transfers.map(({ goal, amountCents }) => ({
        goalId: goal.id,
        name: goal.name,
        amountCents,
      })),
    })),
  };
}
