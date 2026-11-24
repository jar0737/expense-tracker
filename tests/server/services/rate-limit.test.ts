import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import {
  clearRateLimit,
  consumeRateLimit,
  enforceRateLimit,
  rateLimitKey,
} from "@/server/services/rate-limit";
import { resetDb } from "../../helpers/db";

const MINUTE = 60_000;
const LIMIT = { limit: 5, windowMs: 15 * MINUTE };

describe("rate limit", () => {
  const key = rateLimitKey("auth", "/sign-in/email", "203.0.113.10");
  const start = new Date("2026-10-12T10:00:00Z");
  const later = (ms: number) => new Date(start.getTime() + ms);

  async function useUpLimit() {
    for (let attempt = 0; attempt < LIMIT.limit; attempt++) {
      expect((await consumeRateLimit(key, LIMIT, start)).allowed).toBe(true);
    }
  }

  beforeEach(resetDb);

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it("allows 5 attempts and blocks the sixth", async () => {
    await useUpLimit();
    expect((await consumeRateLimit(key, LIMIT, start)).allowed).toBe(false);
  });

  it("stays blocked until the window has passed", async () => {
    await useUpLimit();
    expect(await consumeRateLimit(key, LIMIT, later(LIMIT.windowMs - 1))).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
    });
    expect((await consumeRateLimit(key, LIMIT, later(LIMIT.windowMs))).allowed).toBe(true);
  });

  it("does not let parallel attempts slip past the limit", async () => {
    const results = await Promise.all(
      Array.from({ length: 12 }, () => consumeRateLimit(key, LIMIT, start)),
    );
    expect(results.filter((result) => result.allowed)).toHaveLength(LIMIT.limit);
  });

  it("starts over after clearing", async () => {
    await useUpLimit();
    await clearRateLimit(key);
    expect((await consumeRateLimit(key, LIMIT, start)).allowed).toBe(true);
  });

  it("keeps a long window alive when a short one ends elsewhere", async () => {
    const hourly = { limit: 1, windowMs: 60 * MINUTE };
    const exportKey = rateLimitKey("export", "user");
    await consumeRateLimit(exportKey, hourly, start);
    await consumeRateLimit(key, LIMIT, later(30 * MINUTE));
    expect((await consumeRateLimit(exportKey, hourly, later(30 * MINUTE))).allowed).toBe(false);
  });

  it("removes entries whose window is over", async () => {
    await consumeRateLimit(key, LIMIT, start);
    await consumeRateLimit(rateLimitKey("other"), LIMIT, later(LIMIT.windowMs));
    expect(await prisma.rateLimit.count()).toBe(1);
  });

  it("stores only hashes", () => {
    const hash = rateLimitKey("auth", "/sign-in/email", "203.0.113.10", "anna@example.com");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(rateLimitKey("auth", "/sign-in/email", "203.0.113.10"));
  });

  it("cannot be confused by parts that contain the separator", () => {
    expect(rateLimitKey("a|b", "c")).not.toBe(rateLimitKey("a", "b|c"));
  });

  it("throws 429 with the waiting time once the limit is used up", async () => {
    const limit = { limit: 1, windowMs: 15 * MINUTE };
    await enforceRateLimit(key, limit, start);
    await expect(enforceRateLimit(key, limit, later(MINUTE))).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      status: 429,
      details: { retryAfterSeconds: 840 },
    });
  });
});
