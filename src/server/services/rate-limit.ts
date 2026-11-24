import { createHash } from "node:crypto";
import { AppError } from "@/lib/errors";
import { prisma } from "@/server/db";

export type RateLimit = { limit: number; windowMs: number };

/** Hashed, so the table holds neither e-mail addresses nor IP addresses nor user ids. */
export function rateLimitKey(...parts: string[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

/** Counts one attempt and tells whether it is still within the limit of the current window. */
export async function consumeRateLimit(
  key: string,
  { limit, windowMs }: RateLimit,
  now = new Date(),
) {
  await prisma.rateLimit.deleteMany({ where: { resetAt: { lte: now } } });

  const resetAt = new Date(now.getTime() + windowMs);
  // One atomic statement, so parallel requests cannot slip past the limit.
  const rows = await prisma.$queryRaw<{ count: number; resetAt: Date }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET "count" = "RateLimit"."count" + 1
    RETURNING "count", "resetAt"
  `;
  const row = rows[0]!;
  return {
    allowed: row.count <= limit,
    retryAfterSeconds: Math.ceil((row.resetAt.getTime() - now.getTime()) / 1000),
  };
}

/** Like consumeRateLimit, but answers 429 for a request beyond the limit. */
export async function enforceRateLimit(key: string, limit: RateLimit, now = new Date()) {
  const { allowed, retryAfterSeconds } = await consumeRateLimit(key, limit, now);
  if (allowed) return;
  throw new AppError(
    "TOO_MANY_REQUESTS",
    429,
    "Zu viele Anfragen. Bitte warte etwas und versuche es dann noch einmal.",
    { retryAfterSeconds },
  );
}

export async function clearRateLimit(key: string): Promise<void> {
  await prisma.rateLimit.deleteMany({ where: { key } });
}
