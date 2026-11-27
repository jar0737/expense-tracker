import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { atBerlinTime } from "@/lib/dates";
import { prisma } from "@/server/db";
import { closeDueMonths, closeDueMonthsForUser, closeMonth } from "@/server/jobs/month-close";
import { createRecurringRule } from "@/server/services/recurring";
import { seedDemoData } from "../../../prisma/seed";
import { resetDb } from "../../helpers/db";
import { addBudget, addExpense, addGoal, categoryIdOf, createUser } from "../../helpers/fixtures";
import { captureLogs } from "../../helpers/logs";

const OCTOBER = atBerlinTime("2026-10-03");

async function transfers(userId: string, month: string) {
  const rows = await prisma.savingsTransfer.findMany({
    where: { goal: { userId }, month, source: "ROLLOVER" },
    include: { goal: { select: { name: true } } },
  });
  return Object.fromEntries(rows.map((row) => [row.goal.name, row.amountCents]));
}

async function closedMonths(userId: string) {
  const closes = await prisma.monthClose.findMany({ where: { userId }, orderBy: { month: "asc" } });
  return closes.map((close) => close.month);
}

describe("month close", () => {
  let userId: string;
  let categoryId: string;

  beforeEach(async () => {
    await resetDb();
    userId = await createUser();
    categoryId = await categoryIdOf(userId, "Freizeit");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe("closeMonth", () => {
    it("stores the sums and splits the rollover 70/30", async () => {
      await addBudget(categoryId, 210000, "2026-09");
      await addExpense(userId, categoryId, 178760, "2026-09-10");
      await addGoal(userId, "Notgroschen", { sharePct: 70 });
      await addGoal(userId, "Urlaub", { sharePct: 30 });

      expect(await closeMonth(userId, "2026-09")).toBe(true);

      expect(await prisma.monthClose.findFirst({ where: { userId } })).toMatchObject({
        month: "2026-09",
        budgetCents: 210000,
        expenseCents: 178760,
        incomeCents: 0,
        rolloverCents: 31240,
      });
      expect(await transfers(userId, "2026-09")).toEqual({ Notgroschen: 21868, Urlaub: 9372 });
    });

    it("changes nothing on a second run", async () => {
      await addBudget(categoryId, 10000, "2026-09");
      await addExpense(userId, categoryId, 4000, "2026-09-10");
      await addGoal(userId, "Notgroschen");
      await closeMonth(userId, "2026-09");
      await addExpense(userId, categoryId, 1000, "2026-09-11");

      expect(await closeMonth(userId, "2026-09")).toBe(false);

      expect(await prisma.monthClose.count()).toBe(1);
      expect(await transfers(userId, "2026-09")).toEqual({ Notgroschen: 6000 });
    });

    it("closes once when two runs race", async () => {
      await addBudget(categoryId, 10000, "2026-09");
      await addExpense(userId, categoryId, 4000, "2026-09-10");
      await addGoal(userId, "Notgroschen");

      const results = await Promise.all([
        closeMonth(userId, "2026-09"),
        closeMonth(userId, "2026-09"),
      ]);

      expect(results.filter(Boolean)).toHaveLength(1);
      expect(await transfers(userId, "2026-09")).toEqual({ Notgroschen: 6000 });
    });

    it("transfers nothing when the budget was exceeded", async () => {
      await addBudget(categoryId, 10000, "2026-09");
      await addExpense(userId, categoryId, 12000, "2026-09-10");
      await addGoal(userId, "Notgroschen");

      await closeMonth(userId, "2026-09");

      expect(await prisma.monthClose.findFirst()).toMatchObject({ rolloverCents: 0 });
      expect(await transfers(userId, "2026-09")).toEqual({});
    });

    it("transfers nothing for a month without any booking", async () => {
      await addBudget(categoryId, 10000, "2026-09");
      await addGoal(userId, "Notgroschen");

      await closeMonth(userId, "2026-09");

      expect(await prisma.monthClose.findFirst()).toMatchObject({
        budgetCents: 10000,
        rolloverCents: 0,
      });
      expect(await transfers(userId, "2026-09")).toEqual({});
    });

    it("gives nothing to a reached goal and everything to the rest", async () => {
      await addBudget(categoryId, 10000, "2026-09");
      await addExpense(userId, categoryId, 4000, "2026-09-10");
      await addGoal(userId, "Erreicht", { sharePct: 60, targetCents: 5000, startCents: 5000 });
      await addGoal(userId, "Offen", { sharePct: 40 });

      await closeMonth(userId, "2026-09");

      expect(await transfers(userId, "2026-09")).toEqual({ Offen: 6000 });
    });

    it("leaves archived goals alone", async () => {
      await addBudget(categoryId, 10000, "2026-09");
      await addExpense(userId, categoryId, 4000, "2026-09-10");
      const archived = await addGoal(userId, "Archiviert", { sharePct: 50 });
      await addGoal(userId, "Aktiv", { sharePct: 50 });
      await prisma.savingsGoal.update({
        where: { id: archived },
        data: { archivedAt: new Date() },
      });

      await closeMonth(userId, "2026-09");

      expect(await transfers(userId, "2026-09")).toEqual({ Aktiv: 6000 });
    });

    it("records the rollover even without goals", async () => {
      await addBudget(categoryId, 10000, "2026-09");
      await addExpense(userId, categoryId, 4000, "2026-09-10");

      await closeMonth(userId, "2026-09");

      expect(await prisma.monthClose.findFirst()).toMatchObject({ rolloverCents: 6000 });
      expect(await prisma.savingsTransfer.count()).toBe(0);
    });
  });

  describe("closeDueMonthsForUser", () => {
    it("catches up several months, oldest first, and leaves the running one open", async () => {
      await addBudget(categoryId, 10000, "2026-07");
      for (const month of ["2026-07", "2026-08", "2026-09", "2026-10"]) {
        await addExpense(userId, categoryId, 4000, `${month}-02`);
      }
      // Reached after the second month, so the third rollover must go to the other goal.
      await addGoal(userId, "Klein", { sharePct: 100, targetCents: 12000 });
      await addGoal(userId, "Groß", { sharePct: 0 });

      expect(await closeDueMonthsForUser(userId, OCTOBER)).toBe(3);

      expect(await closedMonths(userId)).toEqual(["2026-07", "2026-08", "2026-09"]);
      expect(await transfers(userId, "2026-08")).toEqual({ Klein: 6000 });
      expect(await transfers(userId, "2026-09")).toEqual({ Groß: 6000 });
    });

    it("does nothing on a second run", async () => {
      await addExpense(userId, categoryId, 4000, "2026-09-02");
      await closeDueMonthsForUser(userId, OCTOBER);
      expect(await closeDueMonthsForUser(userId, OCTOBER)).toBe(0);
    });

    it("has nothing to close for an account without bookings", async () => {
      await addBudget(categoryId, 10000, "2026-07");
      expect(await closeDueMonthsForUser(userId, OCTOBER)).toBe(0);
    });

    it("also closes a gap between two months with bookings", async () => {
      await addExpense(userId, categoryId, 4000, "2026-07-02");
      await addExpense(userId, categoryId, 4000, "2026-09-02");
      await closeDueMonthsForUser(userId, OCTOBER);
      expect(await closedMonths(userId)).toEqual(["2026-07", "2026-08", "2026-09"]);
    });

    it("books due recurring entries first, so the sums are complete", async () => {
      await addBudget(categoryId, 10000, "2026-08");
      await addExpense(userId, categoryId, 1000, "2026-09-02");
      await createRecurringRule(
        userId,
        {
          type: "EXPENSE",
          amountCents: 2500,
          description: "Abo",
          categoryId,
          frequency: "MONTHLY",
          startDate: "2026-09-20",
        },
        atBerlinTime("2026-09-10"),
      );

      await closeDueMonthsForUser(userId, OCTOBER);

      expect(await prisma.monthClose.findFirst({ where: { month: "2026-09" } })).toMatchObject({
        expenseCents: 3500,
        rolloverCents: 6500,
      });
    });

    it("waits with a month whose recurring bookings could not be created", async () => {
      await addExpense(userId, categoryId, 1000, "2026-07-02");
      await createRecurringRule(
        userId,
        {
          type: "EXPENSE",
          amountCents: 2500,
          description: "Abo",
          categoryId,
          frequency: "MONTHLY",
          startDate: "2026-08-20",
        },
        atBerlinTime("2026-08-10"),
      );
      vi.spyOn(prisma.transaction, "createManyAndReturn").mockRejectedValue(new Error("down"));

      await closeDueMonthsForUser(userId, OCTOBER);

      expect(await closedMonths(userId)).toEqual(["2026-07"]);
    });
  });

  describe("closeDueMonths", () => {
    it("closes for every user and keeps their money apart", async () => {
      const other = await createUser();
      const otherCategory = await categoryIdOf(other, "Freizeit");
      await addBudget(categoryId, 10000, "2026-09");
      await addBudget(otherCategory, 20000, "2026-09");
      await addExpense(userId, categoryId, 4000, "2026-09-02");
      await addExpense(other, otherCategory, 4000, "2026-09-02");
      await addGoal(userId, "Ziel A");
      await addGoal(other, "Ziel B");

      expect(await closeDueMonths(OCTOBER)).toBe(2);

      expect(await transfers(userId, "2026-09")).toEqual({ "Ziel A": 6000 });
      expect(await transfers(other, "2026-09")).toEqual({ "Ziel B": 16000 });
    });

    it("goes on with the next user after a failure", async () => {
      const other = await createUser();
      await addExpense(userId, categoryId, 4000, "2026-09-02");
      await addExpense(other, await categoryIdOf(other, "Freizeit"), 4000, "2026-09-02");
      const logs = captureLogs();
      vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("down"));

      expect(await closeDueMonths(OCTOBER)).toBe(1);
      logs.restore();

      expect(await prisma.monthClose.count()).toBe(1);
      expect(logs.lines).toContainEqual(
        expect.objectContaining({
          msg: "month close failed",
          err: expect.objectContaining({ name: "Error" }),
        }),
      );
    });
  });

  it("finds nothing to do with the demo data on 12.10.2026, and October on 1.11.", async () => {
    const demo = await seedDemoData();
    expect(await closeDueMonthsForUser(demo, atBerlinTime("2026-10-12"))).toBe(0);
    expect(await closeDueMonthsForUser(demo, atBerlinTime("2026-11-01"))).toBe(1);

    const close = await prisma.monthClose.findFirst({ where: { userId: demo, month: "2026-10" } });
    expect(close).toMatchObject({
      budgetCents: 210000,
      expenseCents: 176847,
      rolloverCents: 33153,
    });
    expect(await transfers(demo, "2026-10")).toEqual({
      Notgroschen: 23208,
      "Urlaub Portugal": 9945,
    });
  }, 60_000);
});
