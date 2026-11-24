import { prisma } from "@/server/db";
import { deletePendingFiles } from "@/server/services/account";
import { auditRetentionStart } from "@/server/services/audit";

/** Removes what is no longer needed: files of deleted accounts, old audit entries, expired links. */
export async function cleanUp(now = new Date()) {
  const files = await deletePendingFiles();
  const audit = await prisma.auditLog.deleteMany({
    where: { at: { lt: auditRetentionStart(now) } },
  });
  await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.verification.deleteMany({ where: { expiresAt: { lt: now } } });
  return {
    storageDeleted: files.deleted,
    storagePending: files.pending,
    auditDeleted: audit.count,
  };
}
