import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { atBerlinTime, berlinDay } from "@/lib/dates";
import { prisma } from "@/server/db";
import { materializeDue, materializeDueForUser } from "@/server/jobs/recurring";
import {
  createRecurringRule,
  deleteRecurringRule,
  listRecurringRules,
  updateRecurringRule,
} from "@/server/services/recurring";
import { seedDemoData } from "../../../prisma/seed";
import { resetDb } from "../../helpers/db";
import { categoryIdOf, createUser } from "../../helpers/fixtures";

describe("recurring bookings", () => {
  let userId: string;
  let categoryId: string;

  const rule = (overrides: object = {}) => ({
    type: "EXPENSE" as const,
    amountCents: 1000,
    description: "Abo",
    categoryId,
    frequency: "MONTHLY" as const,
    startDate: "2026-01-31",
    ...overrides,
  });

  const bookedDays = async () => {
    const rows = await prisma.transaction.findMany({
      where: { userId },
      orderBy: { bookedAt: "asc" },
    });
    return rows.map((row) => berlinDay(row.bookedAt));
  };

  beforeEach(async () => {
    await resetDb();
    userId = await createUser();
    categoryId = await categoryIdOf(userId, "Freizeit");
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe("materializeDue", () => {
    it("creates 31.01., 28.02., 31.03. and 30.04. for a rule on the 31.", async () => {
      await createRecurringRule(userId, rule(), atBerlinTime("2026-01-01"));
      await materializeDue(atBerlinTime("2026-04-30", 3));
      expect(await bookedDays()).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
    });

    it("uses 29.02. in a leap year", async () => {
      await createRecurringRule(
        userId,
        rule({ startDate: "2028-01-31" }),
        atBerlinTime("2028-01-01"),
      );
      await materializeDue(atBerlinTime("2028-02-29", 3));
      expect(await bookedDays()).toEqual(["2028-01-31", "2028-02-29"]);
    });

    it("sets the month of the booking and the next date", async () => {
      await createRecurringRule(userId, rule(), atBerlinTime("2026-01-01"));
      expect(await materializeDue(atBerlinTime("2026-01-31", 3))).toBe(1);

      const booking = await prisma.transaction.findFirstOrThrow({ where: { userId } });
      expect(booking.month).toBe("2026-01");
      const stored = await prisma.recurringRule.findFirstOrThrow({ where: { userId } });
      expect(berlinDay(stored.nextRunDate)).toBe("2026-02-28");
    });

    it("creates nothing a second time", async () => {
      await createRecurringRule(userId, rule(), atBerlinTime("2026-01-01"));
      const now = atBerlinTime("2026-03-31", 3);
      expect(await materializeDue(now)).toBe(3);
      expect(await materializeDue(now)).toBe(0);
      expect(await prisma.transaction.count()).toBe(3);
    });

    it("creates no duplicates when two runs happen at the same time", async () => {
      await createRecurringRule(userId, rule(), atBerlinTime("2026-01-01"));
      const now = atBerlinTime("2026-06-30", 3);
      const results = await Promise.all([materializeDue(now), materializeDue(now)]);
      expect(results[0]! + results[1]!).toBe(6);
      expect(await prisma.transaction.count()).toBe(6);
    });

    it("skips paused rules and stops at the end date", async () => {
      const paused = await createRecurringRule(
        userId,
        rule({ startDate: "2026-02-01" }),
        atBerlinTime("2026-01-01"),
      );
      await updateRecurringRule(userId, paused.id, { paused: true }, atBerlinTime("2026-01-15"));
      await createRecurringRule(
        userId,
        rule({ startDate: "2026-02-10", endDate: "2026-03-20", description: "Endet" }),
        atBerlinTime("2026-01-01"),
      );

      await materializeDue(atBerlinTime("2026-06-30", 3));

      const rows = await prisma.transaction.findMany({ where: { userId } });
      expect(rows.map((row) => row.description).sort()).toEqual(["Endet", "Endet"]);
    });

    it("limits materializeDueForUser to that user", async () => {
      const other = await createUser();
      const otherCategory = await categoryIdOf(other, "Freizeit");
      const before = atBerlinTime("2026-01-01");
      await createRecurringRule(userId, rule(), before);
      await createRecurringRule(other, rule({ categoryId: otherCategory }), before);

      await materializeDueForUser(userId, atBerlinTime("2026-01-31", 3));

      expect(await prisma.transaction.count({ where: { userId } })).toBe(1);
      expect(await prisma.transaction.count({ where: { userId: other } })).toBe(0);
    });
  });

  it("creates exactly the six bookings due on 01.11.2026 for the demo user", async () => {
    const demo = await seedDemoData();
    const countBefore = await prisma.transaction.count({ where: { userId: demo } });

    expect(await materializeDue(atBerlinTime("2026-11-01", 3))).toBe(6);

    const november = await prisma.transaction.findMany({
      where: { userId: demo, month: "2026-11" },
    });
    expect(november.map((row) => row.description).sort()).toEqual([
      "Deutschlandticket",
      "Gehalt",
      "Haftpflichtversicherung",
      "Handyvertrag",
      "Miete",
      "Spotify",
    ]);
    expect(await prisma.transaction.count({ where: { userId: demo } })).toBe(countBefore + 6);
  }, 60_000);

  describe("createRecurringRule", () => {
    it("creates past bookings right away when the start lies in the past", async () => {
      const created = await createRecurringRule(
        userId,
        rule({ startDate: "2026-08-15" }),
        atBerlinTime("2026-10-12"),
      );
      expect(await bookedDays()).toEqual(["2026-08-15", "2026-09-15"]);
      expect(created.nextRunDate).toBe("2026-10-15");
    });

    it("creates the booking right away when the start is today", async () => {
      await createRecurringRule(
        userId,
        rule({ startDate: "2026-10-12" }),
        atBerlinTime("2026-10-12", 8),
      );
      expect(await bookedDays()).toEqual(["2026-10-12"]);
    });

    it("creates nothing yet for a start in the future", async () => {
      const created = await createRecurringRule(
        userId,
        rule({ startDate: "2026-11-15" }),
        atBerlinTime("2026-10-12"),
      );
      expect(await bookedDays()).toEqual([]);
      expect(created.nextRunDate).toBe("2026-11-15");
    });

    it("allows a start 12 months back and refuses an earlier one", async () => {
      const now = atBerlinTime("2026-10-12");
      await expect(
        createRecurringRule(userId, rule({ startDate: "2025-10-01" }), now),
      ).resolves.toBeTruthy();
      await expect(
        createRecurringRule(userId, rule({ startDate: "2025-09-30" }), now),
      ).rejects.toMatchObject({ status: 400 });
    });

    it("refuses an end before the start and a category of the wrong kind", async () => {
      const now = atBerlinTime("2026-10-12");
      await expect(
        createRecurringRule(userId, rule({ startDate: "2026-11-01", endDate: "2026-10-01" }), now),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        createRecurringRule(userId, rule({ type: "INCOME" }), now),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  describe("updateRecurringRule", () => {
    it("changes only future bookings", async () => {
      const created = await createRecurringRule(
        userId,
        rule({ startDate: "2026-09-01" }),
        atBerlinTime("2026-09-02"),
      );
      await updateRecurringRule(
        userId,
        created.id,
        { amountCents: 2000 },
        atBerlinTime("2026-09-02"),
      );
      await materializeDue(atBerlinTime("2026-10-01", 3));

      const rows = await prisma.transaction.findMany({
        where: { userId },
        orderBy: { bookedAt: "asc" },
      });
      expect(rows.map((row) => row.amountCents)).toEqual([1000, 2000]);
    });

    it("does not make up dates missed during a pause", async () => {
      const created = await createRecurringRule(
        userId,
        rule({ startDate: "2026-02-01" }),
        atBerlinTime("2026-01-15"),
      );
      await updateRecurringRule(userId, created.id, { paused: true }, atBerlinTime("2026-01-20"));
      const resumed = await updateRecurringRule(
        userId,
        created.id,
        { paused: false },
        atBerlinTime("2026-05-15"),
      );
      expect(resumed).toMatchObject({ paused: false, nextRunDate: "2026-06-01" });

      await materializeDue(atBerlinTime("2026-06-01", 3));
      expect(await bookedDays()).toEqual(["2026-06-01"]);
    });

    it("answers 404 for an unknown rule", async () => {
      await expect(updateRecurringRule(userId, "nope", { paused: true })).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  describe("deleteRecurringRule", () => {
    it("keeps the bookings and removes their link", async () => {
      const created = await createRecurringRule(
        userId,
        rule({ startDate: "2026-09-01" }),
        atBerlinTime("2026-09-02"),
      );
      await deleteRecurringRule(userId, created.id);

      expect(await listRecurringRules(userId)).toEqual([]);
      const booking = await prisma.transaction.findFirstOrThrow({ where: { userId } });
      expect(booking.recurringRuleId).toBeNull();
    });
  });
});
