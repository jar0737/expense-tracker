import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import {
  AUTH_WINDOW_MS,
  authAttemptKey,
  clearAuthAttempts,
  consumeAuthAttempt,
  MAX_AUTH_ATTEMPTS,
} from "@/server/services/auth-rate-limit";
import { resetDb } from "../../helpers/db";

describe("auth rate limit", () => {
  const key = authAttemptKey("/sign-in/email", "203.0.113.10", "anna@example.com");
  const start = new Date("2026-10-12T10:00:00Z");

  async function useUpLimit() {
    for (let attempt = 0; attempt < MAX_AUTH_ATTEMPTS; attempt++) {
      expect(await consumeAuthAttempt(key, start)).toBe(true);
    }
  }

  beforeEach(resetDb);

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it("allows 5 attempts and blocks the sixth", async () => {
    await useUpLimit();
    expect(await consumeAuthAttempt(key, start)).toBe(false);
  });

  it("stays blocked until the window of 15 minutes has passed", async () => {
    await useUpLimit();
    const almost = new Date(start.getTime() + AUTH_WINDOW_MS - 1);
    expect(await consumeAuthAttempt(key, almost)).toBe(false);

    const after = new Date(start.getTime() + AUTH_WINDOW_MS);
    expect(await consumeAuthAttempt(key, after)).toBe(true);
  });

  it("does not let parallel attempts slip past the limit", async () => {
    const results = await Promise.all(
      Array.from({ length: 12 }, () => consumeAuthAttempt(key, start)),
    );
    expect(results.filter(Boolean)).toHaveLength(MAX_AUTH_ATTEMPTS);
  });

  it("starts over after clearing", async () => {
    await useUpLimit();
    await clearAuthAttempts(key);
    expect(await consumeAuthAttempt(key, start)).toBe(true);
  });

  it("treats addresses the same regardless of case and spaces", () => {
    expect(authAttemptKey("/p", "1.1.1.1", " Anna@Example.com ")).toBe(
      authAttemptKey("/p", "1.1.1.1", "anna@example.com"),
    );
  });
});
