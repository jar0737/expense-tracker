import type { Prisma } from "@/generated/prisma/client";

/**
 * Serializes work on one user's shares, balances and alerts until the transaction ends. The weaker
 * lock mode still lets others insert rows that refer to the user.
 */
export async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
}
