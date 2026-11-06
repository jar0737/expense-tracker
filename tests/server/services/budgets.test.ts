import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { atBerlinTime } from "@/lib/dates";
import { prisma } from "@/server/db";
import { getBudgetHistory, getBudgetMonth, setBudgets } from "@/server/services/budgets";
import { deleteCategory } from "@/server/services/categories";
import { DEMO_EMAIL, seedDemoData } from "../../../prisma/seed";
import { resetDb } from "../../helpers/db";
import { addExpense, categoryIdOf, createUser } from "../../helpers/fixtures";

const OCTOBER_NOW = atBerlinTime("2026-10-12");

describe("budgets", () => {
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe("with demo data", () => {
    let userId: string;

    const statusOf = async (month: string, name: string) =>
      (await getBudgetMonth(userId, month)).categories.find((c) => c.name === name)!;

    beforeAll(async () => {
      await resetDb();
      userId = await seedDemoData();
    }, 60_000);

    beforeEach(async () => {
      await prisma.userSettings.update({
        where: { userId },
        data: { warnThresholdPct: 80, monthlyTotalCents: null },
      });
    });

    it("shows Freizeit over budget and Abos & Verträge as warning in October", async () => {
      expect(await statusOf("2026-10", "Freizeit")).toMatchObject({
        budgetCents: 20000,
        spentCents: 23150,
        utilizationPct: 116,
        status: "OVER",
      });
      expect(await statusOf("2026-10", "Abos & Verträge")).toMatchObject({
        utilizationPct: 86,
        status: "WARN",
      });
    });

    it("switches Abos & Verträge to OK at a threshold of 90", async () => {
      await prisma.userSettings.update({ where: { userId }, data: { warnThresholdPct: 90 } });
      const view = await getBudgetMonth(userId, "2026-10");
      expect(view.warnThresholdPct).toBe(90);
      expect(view.categories.find((c) => c.name === "Abos & Verträge")?.status).toBe("OK");
    });

    it("adds up the month, without a total there is nothing free", async () => {
      const view = await getBudgetMonth(userId, "2026-10");
      expect(view).toMatchObject({
        totalCents: 210000,
        assignedCents: 210000,
        freeCents: null,
        spentCents: 176847,
      });
      expect(view.categories.find((c) => c.name === "Wohnen")?.budgetSharePct).toBe(45);
    });

    it("shows what is free when a total is set", async () => {
      await prisma.userSettings.update({
        where: { userId },
        data: { monthlyTotalCents: 250000 },
      });
      expect(await getBudgetMonth(userId, "2026-10")).toMatchObject({
        totalCents: 250000,
        assignedCents: 210000,
        freeCents: 40000,
      });
    });

    it("returns the history of closed months, oldest first", async () => {
      const history = await getBudgetHistory(userId, 6, OCTOBER_NOW);
      expect(history.months).toEqual([
        "2026-04",
        "2026-05",
        "2026-06",
        "2026-07",
        "2026-08",
        "2026-09",
      ]);
      const freizeit = history.categories.find((c) => c.name === "Freizeit")!;
      expect(freizeit.utilizationPct).toEqual([116, 92, 118, 99, 97, 114]);
    });

    it("gives no percentage for months before the first budget", async () => {
      const history = await getBudgetHistory(userId, 13, OCTOBER_NOW);
      expect(history.months[0]).toBe("2025-09");
      expect(history.categories[0]?.utilizationPct[0]).toBeNull();
    });

    it("does not change October when a new budget starts in November", async () => {
      const before = await getBudgetMonth(userId, "2026-10");
      const freizeit = await categoryIdOf(userId, "Freizeit");

      const november = await setBudgets(
        userId,
        "2026-11",
        [{ categoryId: freizeit, amountCents: 30000 }],
        OCTOBER_NOW,
      );

      expect(november.categories.find((c) => c.name === "Freizeit")?.budgetCents).toBe(30000);
      expect(await getBudgetMonth(userId, "2026-10")).toEqual(before);
      await prisma.categoryBudget.deleteMany({ where: { effectiveFrom: "2026-11" } });
    });

    it("keeps all sums when a category is deleted with a target", async () => {
      const total = async () =>
        (await prisma.transaction.aggregate({ where: { userId }, _sum: { amountCents: true } }))
          ._sum.amountCents;
      const before = await total();
      const octoberSpent = (await getBudgetMonth(userId, "2026-10")).spentCents;

      await deleteCategory(
        userId,
        await categoryIdOf(userId, "Gesundheit"),
        await categoryIdOf(userId, "Sonstiges"),
      );

      expect(await total()).toBe(before);
      expect((await getBudgetMonth(userId, "2026-10")).spentCents).toBe(octoberSpent);
      expect(await prisma.user.count({ where: { email: DEMO_EMAIL } })).toBe(1);
    });
  });

  describe("setBudgets", () => {
    let userId: string;
    let categoryId: string;

    beforeEach(async () => {
      await resetDb();
      userId = await createUser();
      categoryId = await categoryIdOf(userId, "Freizeit");
    });

    const setFreizeit = (month: string, amountCents: number) =>
      setBudgets(userId, month, [{ categoryId, amountCents }], OCTOBER_NOW);

    it("updates the entry of the same month instead of adding one", async () => {
      await setFreizeit("2026-10", 100);
      await setFreizeit("2026-10", 200);
      const rows = await prisma.categoryBudget.findMany({ where: { categoryId } });
      expect(rows).toHaveLength(1);
      expect(rows[0]?.amountCents).toBe(200);
    });

    it("locks past months and allows the current one", async () => {
      await expect(setFreizeit("2026-09", 100)).rejects.toMatchObject({
        status: 409,
        code: "MONTH_CLOSED",
      });
      await expect(setFreizeit("2026-10", 100)).resolves.toBeTruthy();
    });

    it("accepts 0 as no budget", async () => {
      await setFreizeit("2026-10", 100);
      await setFreizeit("2026-11", 0);
      const view = await getBudgetMonth(userId, "2026-11");
      expect(view.categories.find((c) => c.id === categoryId)).toMatchObject({
        budgetCents: 0,
        status: "OK",
      });
    });

    it("writes nothing when one category is not valid", async () => {
      const gehalt = await categoryIdOf(userId, "Gehalt");
      await expect(
        setBudgets(
          userId,
          "2026-10",
          [
            { categoryId, amountCents: 100 },
            { categoryId: gehalt, amountCents: 100 },
          ],
          OCTOBER_NOW,
        ),
      ).rejects.toMatchObject({ status: 404 });
      expect(await prisma.categoryBudget.count()).toBe(0);
    });
  });

  describe("archived categories", () => {
    it("stay visible only in months with bookings", async () => {
      await resetDb();
      const userId = await createUser();
      const categoryId = await categoryIdOf(userId, "Freizeit");
      await addExpense(userId, categoryId, 500, "2026-09-10");
      await prisma.category.update({
        where: { id: categoryId },
        data: { archivedAt: new Date() },
      });

      const names = async (month: string) =>
        (await getBudgetMonth(userId, month)).categories.map((c) => c.name);
      expect(await names("2026-09")).toContain("Freizeit");
      expect(await names("2026-10")).not.toContain("Freizeit");
    });
  });
});
