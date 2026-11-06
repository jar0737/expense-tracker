import { createHash } from "node:crypto";
import { prisma } from "@/server/db";

export const MAX_AUTH_ATTEMPTS = 5;
export const AUTH_WINDOW_MS = 15 * 60 * 1000;

/** Hashed, so the table holds neither e-mail addresses nor IP addresses. */
export function authAttemptKey(path: string, ip: string, email: string): string {
  return createHash("sha256").update(`${path}|${ip}|${email.trim().toLowerCase()}`).digest("hex");
}

/** Counts one attempt. Returns false once the limit of the current window is used up. */
export async function consumeAuthAttempt(key: string, now = new Date()): Promise<boolean> {
  const expired = new Date(now.getTime() - AUTH_WINDOW_MS);
  await prisma.authRateLimit.deleteMany({ where: { windowStart: { lte: expired } } });

  // One atomic statement, so parallel requests cannot slip past the limit.
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "AuthRateLimit" ("key", "count", "windowStart")
    VALUES (${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET "count" = "AuthRateLimit"."count" + 1
    RETURNING "count"
  `;
  return (rows[0]?.count ?? 0) <= MAX_AUTH_ATTEMPTS;
}

export async function clearAuthAttempts(key: string): Promise<void> {
  await prisma.authRateLimit.deleteMany({ where: { key } });
}
