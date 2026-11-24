import { AppError } from "@/lib/errors";
import { auth } from "@/server/auth/auth";
import { prisma } from "@/server/db";
import { deletePrefix, signedGetUrl } from "@/server/storage/s3";
import { auditEntry } from "./audit";

const RECEIPT_LINK_SECONDS = 24 * 60 * 60;

/** Everything stored about a user, without credentials and internal keys (GDPR Art. 20). */
export async function collectUserData(userId: string, now = new Date()) {
  const own = { where: { userId }, omit: { userId: true } } as const;
  const [
    profile,
    settings,
    categories,
    budgets,
    transactions,
    recurringRules,
    templates,
    goals,
    savingsTransfers,
    monthCloses,
    alerts,
    recommendationDismissals,
    receipts,
  ] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        email: true,
        emailVerified: true,
        name: true,
        firstName: true,
        lastName: true,
        accountNotes: true,
        createdAt: true,
      },
    }),
    prisma.userSettings.findUniqueOrThrow(own),
    prisma.category.findMany(own),
    prisma.categoryBudget.findMany({ where: { category: { userId } } }),
    prisma.transaction.findMany({ ...own, orderBy: { bookedAt: "asc" } }),
    prisma.recurringRule.findMany(own),
    prisma.template.findMany(own),
    prisma.savingsGoal.findMany(own),
    prisma.savingsTransfer.findMany({ where: { goal: { userId } } }),
    prisma.monthClose.findMany(own),
    prisma.alert.findMany(own),
    prisma.recommendationDismissal.findMany(own),
    prisma.receipt.findMany(own),
  ]);

  return {
    exportedAt: now.toISOString(),
    profile,
    settings,
    categories,
    budgets,
    transactions,
    recurringRules,
    templates,
    goals,
    savingsTransfers,
    monthCloses,
    alerts,
    recommendationDismissals,
    receipts: await Promise.all(
      receipts.map(async ({ storageKey, ...receipt }) => ({
        ...receipt,
        url: await signedGetUrl(storageKey, RECEIPT_LINK_SECONDS),
        urlExpiresInSeconds: RECEIPT_LINK_SECONDS,
      })),
    ),
  };
}

export async function exportUserData(userId: string, now = new Date()) {
  const data = await collectUserData(userId, now);
  await prisma.auditLog.create({ data: auditEntry("DATA_EXPORTED", userId, now) });
  return data;
}

async function assertPassword(userId: string, password: string) {
  const { password: hasher } = await auth.$context;
  const account = await prisma.account.findFirst({
    where: { userId, providerId: "credential" },
    select: { password: true },
  });
  if (!account?.password || !(await hasher.verify({ hash: account.password, password }))) {
    throw new AppError("INVALID_PASSWORD", 401, "Das Passwort stimmt nicht.");
  }
}

/** Deletes the files noted for deletion. What fails stays noted and is tried again next time. */
export async function deletePendingFiles(prefix?: string) {
  const pending = await prisma.pendingStorageDeletion.findMany({ where: { prefix } });
  let deleted = 0;
  for (const entry of pending) {
    try {
      await deletePrefix(entry.prefix);
      await prisma.pendingStorageDeletion.delete({ where: { id: entry.id } });
      deleted += 1;
    } catch (error) {
      // Only the name: the message could hold the storage key.
      console.error(
        "Deleting stored files failed:",
        error instanceof Error ? error.name : typeof error,
      );
    }
  }
  return { deleted, pending: pending.length - deleted };
}

/**
 * Deletes an account for good. The files are noted in the same transaction and removed right after,
 * so neither a storage failure nor a crash can leave files behind without a record of them.
 */
export async function deleteAccount(userId: string, password: string, now = new Date()) {
  await assertPassword(userId, password);

  const prefix = `users/${userId}/`;
  await prisma.$transaction([
    prisma.pendingStorageDeletion.create({ data: { prefix } }),
    // Open reset links name the user, but have no relation to cascade over.
    prisma.verification.deleteMany({ where: { value: userId } }),
    prisma.user.delete({ where: { id: userId } }),
    prisma.auditLog.create({ data: auditEntry("ACCOUNT_DELETED", userId, now) }),
  ]);
  await deletePendingFiles(prefix);
}
