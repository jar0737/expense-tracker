import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { atBerlinTime } from "@/lib/dates";
import { prisma } from "@/server/db";
import {
  createTransaction,
  createTransactionsBulk,
  deleteTransaction,
  getTransactionSummary,
  listTransactions,
  updateTransaction,
} from "@/server/services/transactions";
import { seedDemoData } from "../../../prisma/seed";
import { resetDb } from "../../helpers/db";
import { addExpense, categoryIdOf, createUser } from "../../helpers/fixtures";

const OCTOBER_NOW = atBerlinTime("2026-10-12");

describe("transactions", () => {
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe("with demo data", () => {
    let userId: string;

    beforeAll(async () => {
      await resetDb();
      userId = await seedDemoData();
    }, 60_000);

    it("lists the 22 October bookings and the summary adds up", async () => {
      const { items, nextCursor } = await listTransactions(userId, {
        month: "2026-10",
        limit: 50,
      });
      expect(items).toHaveLength(22);
      expect(nextCursor).toBeNull();

      const summary = await getTransactionSummary(userId, "2026-10", OCTOBER_NOW);
      expect(summary).toMatchObject({
        count: 22,
        incomeCents: 367000,
        expenseCents: 176847,
        balanceCents: 190153,
      });
      expect(summary.expensePerDayCents).toHaveLength(31);
      expect(summary.expensePerDayCents[0]).toBe(108898);
      expect(summary.expensePerDayCents.reduce((a, b) => a + b)).toBe(176847);
    });

    it("averages the bookings outside recurring rules over the days so far", async () => {
      const summary = await getTransactionSummary(userId, "2026-10", OCTOBER_NOW);
      expect(summary.averageDailyVariableCents).toBe(5255);
    });

    it.each([
      ["rewe", "REWE Wocheneinkauf"],
      ["REWE WOCHE", "REWE Wocheneinkauf"],
      ["64,30", "REWE Wocheneinkauf"],
      ["64.30", "REWE Wocheneinkauf"],
      ["12.10.2026", "REWE Wocheneinkauf"],
    ])("finds a booking by %j", async (q, expected) => {
      const { items } = await listTransactions(userId, { month: "2026-10", q, limit: 50 });
      expect(items.map((item) => item.description)).toContain(expected);
    });

    it("finds by category name", async () => {
      const { items } = await listTransactions(userId, {
        month: "2026-10",
        q: "gesundheit",
        limit: 50,
      });
      expect(items.map((item) => item.description)).toEqual(["Apotheke"]);
    });

    it("filters by type, category and recurring", async () => {
      const list = (filter: object) =>
        listTransactions(userId, { month: "2026-10", limit: 50, ...filter });
      expect((await list({ type: "INCOME" })).items).toHaveLength(2);
      expect((await list({ recurring: true })).items).toHaveLength(8);
      expect((await list({ recurring: false })).items).toHaveLength(14);
      const categoryId = await categoryIdOf(userId, "Freizeit");
      expect((await list({ categoryId })).items).toHaveLength(4);
    });

    it("marks recurring bookings and receipts", async () => {
      const { items } = await listTransactions(userId, { month: "2026-10", limit: 50 });
      const byName = (name: string) => items.find((item) => item.description === name)!;
      expect(byName("Miete")).toMatchObject({ isRecurring: true, hasReceipt: false });
      expect(byName("REWE Wocheneinkauf")).toMatchObject({
        isRecurring: false,
        hasReceipt: true,
        flagged: false,
        date: "2026-10-12",
        category: { name: "Lebensmittel" },
      });
    });

    it("sorts newest first and pages through without duplicates or gaps", async () => {
      const seen: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await listTransactions(userId, { month: "2026-10", limit: 5, cursor });
        expect(page.items.length).toBeLessThanOrEqual(5);
        seen.push(...page.items.map((item) => item.id));
        cursor = page.nextCursor ?? undefined;
      } while (cursor);

      expect(seen).toHaveLength(22);
      expect(new Set(seen).size).toBe(22);

      const all = await listTransactions(userId, { month: "2026-10", limit: 50 });
      expect(all.items.map((item) => item.id)).toEqual(seen);
      expect(all.items[0]?.description).toBe("REWE Wocheneinkauf");
    });
  });

  describe("writing", () => {
    let userId: string;
    let freizeit: string;
    let gehalt: string;

    const expense = (overrides: object = {}) => ({
      type: "EXPENSE" as const,
      amountCents: 2450,
      date: "2026-10-12",
      description: "Kinokarten",
      categoryId: freizeit,
      ...overrides,
    });

    beforeEach(async () => {
      await resetDb();
      userId = await createUser();
      freizeit = await categoryIdOf(userId, "Freizeit");
      gehalt = await categoryIdOf(userId, "Gehalt");
      await prisma.categoryBudget.create({
        data: { categoryId: freizeit, effectiveFrom: "2026-01", amountCents: 20000 },
      });
    });

    describe("createTransaction", () => {
      it("returns the booking, its budget impact and empty alerts", async () => {
        await addExpense(userId, freizeit, 23150);
        const result = await createTransaction(userId, expense());
        expect(result.transaction).toMatchObject({
          amountCents: 2450,
          date: "2026-10-12",
          month: "2026-10",
        });
        expect(result.budgetImpact).toEqual({
          categoryId: freizeit,
          spentCents: 25600,
          budgetCents: 20000,
          utilizationPct: 128,
          status: "OVER",
        });
        expect(result.alerts).toEqual([]);
      });

      it("has no budget impact for income", async () => {
        const result = await createTransaction(
          userId,
          expense({ type: "INCOME", categoryId: gehalt }),
        );
        expect(result.budgetImpact).toBeNull();
      });

      it("stores a plain date at 12:00 Berlin time", async () => {
        const { transaction } = await createTransaction(userId, expense());
        expect(transaction.bookedAt).toBe("2026-10-12T10:00:00.000Z");
      });

      it.each([
        // Shortly before midnight in Berlin, already the next month in Berlin but not in UTC.
        ["2026-10-31T23:30:00Z", "2026-11", "2026-11-01"],
        ["2026-10-31T22:59:00Z", "2026-10", "2026-10-31"],
        ["2026-06-30T22:30:00Z", "2026-07", "2026-07-01"],
        // Days of the time change keep their day and month.
        ["2026-03-29", "2026-03", "2026-03-29"],
        ["2026-10-25", "2026-10", "2026-10-25"],
      ])("assigns %s to month %s", async (date, month, day) => {
        const { transaction } = await createTransaction(userId, expense({ date }));
        expect(transaction).toMatchObject({ month, date: day });
      });

      it("refuses an expense on an income category, in German", async () => {
        await expect(
          createTransaction(userId, expense({ categoryId: gehalt })),
        ).rejects.toMatchObject({
          status: 400,
          message: "Diese Kategorie gehört nicht zu Ausgaben.",
        });
      });

      it("refuses income on an expense category, in German", async () => {
        await expect(createTransaction(userId, expense({ type: "INCOME" }))).rejects.toMatchObject({
          status: 400,
          message: "Diese Kategorie gehört nicht zu Einnahmen.",
        });
      });

      it("creates a rule and links the first booking when recurring is set", async () => {
        const { transaction } = await createTransaction(
          userId,
          expense({ recurring: { frequency: "MONTHLY" }, date: "2026-10-31" }),
        );
        expect(transaction.isRecurring).toBe(true);
        const rule = await prisma.recurringRule.findFirstOrThrow({ where: { userId } });
        expect(rule.nextRunDate).toEqual(atBerlinTime("2026-11-30"));
      });

      it("creates no rule when the category does not fit", async () => {
        await expect(
          createTransaction(
            userId,
            expense({ categoryId: gehalt, recurring: { frequency: "MONTHLY" } }),
          ),
        ).rejects.toMatchObject({ status: 400 });
        expect(await prisma.recurringRule.count()).toBe(0);
      });
    });

    describe("updateTransaction", () => {
      it("moves the month along with the date", async () => {
        const { id } = await addExpense(userId, freizeit, 500, "2026-10-12");
        const { transaction } = await updateTransaction(
          userId,
          id,
          { date: "2026-11-02" },
          OCTOBER_NOW,
        );
        expect(transaction.month).toBe("2026-11");
      });

      it("warns only for closed months", async () => {
        const open = await addExpense(userId, freizeit, 500, "2026-10-12");
        const closed = await addExpense(userId, freizeit, 500, "2026-09-12");

        const fine = await updateTransaction(userId, open.id, { amountCents: 600 }, OCTOBER_NOW);
        expect(fine).not.toHaveProperty("warning");

        const warned = await updateTransaction(
          userId,
          closed.id,
          { amountCents: 600 },
          OCTOBER_NOW,
        );
        expect(warned.warning).toBe("MONTH_CLOSED");
        expect(warned.transaction.amountCents).toBe(600);
      });

      it("does not recompute the month close", async () => {
        const closed = await addExpense(userId, freizeit, 500, "2026-09-12");
        const monthClose = await prisma.monthClose.create({
          data: {
            userId,
            month: "2026-09",
            budgetCents: 1000,
            expenseCents: 500,
            incomeCents: 0,
            rolloverCents: 500,
          },
        });
        await updateTransaction(userId, closed.id, { amountCents: 900 }, OCTOBER_NOW);
        const after = await prisma.monthClose.findUniqueOrThrow({ where: { id: monthClose.id } });
        expect(after.rolloverCents).toBe(500);
      });

      it("checks the kind when type or category change", async () => {
        const { id } = await addExpense(userId, freizeit, 500);
        await expect(updateTransaction(userId, id, { categoryId: gehalt })).rejects.toMatchObject({
          status: 400,
        });
        const { transaction } = await updateTransaction(userId, id, {
          type: "INCOME",
          categoryId: gehalt,
        });
        expect(transaction.type).toBe("INCOME");
      });

      it("answers 404 for an unknown booking", async () => {
        await expect(updateTransaction(userId, "nope", { amountCents: 1 })).rejects.toMatchObject({
          status: 404,
        });
      });
    });

    describe("deleteTransaction", () => {
      it("deletes and warns only for closed months", async () => {
        const open = await addExpense(userId, freizeit, 500, "2026-10-12");
        const closed = await addExpense(userId, freizeit, 500, "2026-09-12");
        expect(await deleteTransaction(userId, open.id, OCTOBER_NOW)).toEqual({});
        expect(await deleteTransaction(userId, closed.id, OCTOBER_NOW)).toEqual({
          warning: "MONTH_CLOSED",
        });
        expect(await prisma.transaction.count()).toBe(0);
      });

      it("answers 404 for an unknown booking", async () => {
        await expect(deleteTransaction(userId, "nope")).rejects.toMatchObject({ status: 404 });
      });
    });

    describe("createTransactionsBulk", () => {
      it("saves all entries", async () => {
        const result = await createTransactionsBulk(userId, [
          expense(),
          expense({ description: "Zweite", recurring: { frequency: "MONTHLY" } }),
        ]);
        expect(result.count).toBe(2);
        expect(await prisma.transaction.count()).toBe(2);
        expect(await prisma.recurringRule.count()).toBe(1);
      });

      it("saves nothing and names the index when a category does not fit", async () => {
        await expect(
          createTransactionsBulk(userId, [
            expense(),
            expense({ categoryId: gehalt }),
            expense(),
            expense({ categoryId: "nope" }),
          ]),
        ).rejects.toMatchObject({
          status: 400,
          details: {
            items: [
              {
                index: 1,
                field: "categoryId",
                message: "Diese Kategorie gehört nicht zu Ausgaben.",
              },
              { index: 3, field: "categoryId", message: "Kategorie nicht gefunden." },
            ],
          },
        });
        expect(await prisma.transaction.count()).toBe(0);
      });

      it("rolls back when the database refuses an entry halfway", async () => {
        // Passes the validation of this service, but does not fit the Int column.
        await expect(
          createTransactionsBulk(userId, [
            expense({ recurring: { frequency: "MONTHLY" } }),
            expense({ amountCents: 3_000_000_000 }),
          ]),
        ).rejects.toThrow();
        expect(await prisma.transaction.count()).toBe(0);
        expect(await prisma.recurringRule.count()).toBe(0);
      });
    });

    describe("getTransactionSummary", () => {
      it("uses all days for a past month and no days for a future month", async () => {
        await addExpense(userId, freizeit, 3000, "2026-09-10");
        const past = await getTransactionSummary(userId, "2026-09", OCTOBER_NOW);
        expect(past.averageDailyVariableCents).toBe(100);
        const future = await getTransactionSummary(userId, "2026-12", OCTOBER_NOW);
        expect(future).toMatchObject({ count: 0, averageDailyVariableCents: 0 });
      });
    });
  });
});
