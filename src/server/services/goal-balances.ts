import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";

type Db = Prisma.TransactionClient;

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

export type GoalWithBalance = Awaited<ReturnType<typeof activeGoalsWithBalance>>[number];
