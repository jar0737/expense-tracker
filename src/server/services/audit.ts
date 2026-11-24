import { createHmac } from "node:crypto";
import type { AuditAction } from "@/generated/prisma/client";
import { env } from "@/lib/env";

const RETENTION_DAYS = 90;

/** Keyed, so the hash cannot be traced back by trying out known ids. */
export function auditEntry(action: AuditAction, userId: string, at: Date) {
  const userHash = createHmac("sha256", env.BETTER_AUTH_SECRET).update(userId).digest("hex");
  return { action, userHash, at };
}

export function auditRetentionStart(now: Date): Date {
  return new Date(now.getTime() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
}
