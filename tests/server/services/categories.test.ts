import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { atBerlinTime } from "@/lib/dates";
import { CATEGORY_COLORS, INCOME_COLOR } from "@/lib/palette";
import { prisma } from "@/server/db";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "@/server/services/categories";
import { resetDb } from "../../helpers/db";
import { addExpense, categoryIdOf, createUser } from "../../helpers/fixtures";

describe("categories", () => {
  let userId: string;

  beforeEach(async () => {
    await resetDb();
    userId = await createUser();
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe("listCategories", () => {
    it("sorts by sortOrder and filters by kind", async () => {
      const names = (await listCategories(userId, "EXPENSE")).map((c) => c.name);
      expect(names).toEqual(["Wohnen", "Lebensmittel", "Mobilität", "Freizeit", "Sonstiges"]);
      expect((await listCategories(userId)).length).toBe(7);
    });

    it("leaves out archived categories", async () => {
      const id = await categoryIdOf(userId, "Freizeit");
      await prisma.category.update({ where: { id }, data: { archivedAt: new Date() } });
      const names = (await listCategories(userId, "EXPENSE")).map((c) => c.name);
      expect(names).not.toContain("Freizeit");
    });

    it("shows the budget that applies now", async () => {
      const categoryId = await categoryIdOf(userId, "Freizeit");
      await prisma.categoryBudget.createMany({
        data: [
          { categoryId, effectiveFrom: "2026-01", amountCents: 100 },
          { categoryId, effectiveFrom: "2026-11", amountCents: 200 },
        ],
      });
      const budgetAt = async (now: Date) =>
        (await listCategories(userId, "EXPENSE", now)).find((c) => c.id === categoryId)
          ?.budgetCents;
      expect(await budgetAt(atBerlinTime("2026-10-12"))).toBe(100);
      expect(await budgetAt(atBerlinTime("2026-11-02"))).toBe(200);
    });
  });

  describe("createCategory", () => {
    it("takes the next free palette color", async () => {
      const category = await createCategory(userId, { name: "Haustier", kind: "EXPENSE" });
      expect(category.color).toBe(CATEGORY_COLORS[5]);
      expect(category.sortOrder).toBe(5);
      expect(category.budgetCents).toBe(0);
    });

    it("uses the income color for income", async () => {
      const category = await createCategory(userId, { name: "Zinsen", kind: "INCOME" });
      expect(category.color).toBe(INCOME_COLOR);
    });

    it("creates the budget from the current month on", async () => {
      const category = await createCategory(
        userId,
        { name: "Haustier", kind: "EXPENSE", budgetCents: 5000 },
        atBerlinTime("2026-10-12"),
      );
      expect(category.budgetCents).toBe(5000);
      const budget = await prisma.categoryBudget.findFirstOrThrow({
        where: { categoryId: category.id },
      });
      expect(budget.effectiveFrom).toBe("2026-10");
    });

    it("refuses a budget for income", async () => {
      await expect(
        createCategory(userId, { name: "Zinsen", kind: "INCOME", budgetCents: 100 }),
      ).rejects.toMatchObject({ status: 400 });
    });

    it("answers 409 for a name that exists, but allows it for the other kind", async () => {
      await expect(
        createCategory(userId, { name: "Freizeit", kind: "EXPENSE" }),
      ).rejects.toMatchObject({ status: 409, message: "Diese Kategorie gibt es schon." });
      await expect(
        createCategory(userId, { name: "Freizeit", kind: "INCOME" }),
      ).resolves.toMatchObject({ name: "Freizeit" });
    });
  });

  describe("updateCategory", () => {
    it("renames, recolors and sorts", async () => {
      const id = await categoryIdOf(userId, "Freizeit");
      const updated = await updateCategory(userId, id, {
        name: "Hobby",
        color: CATEGORY_COLORS[6],
        sortOrder: 9,
      });
      expect(updated).toMatchObject({ name: "Hobby", color: CATEGORY_COLORS[6], sortOrder: 9 });
    });

    it("answers 409 for a taken name", async () => {
      const id = await categoryIdOf(userId, "Freizeit");
      await expect(updateCategory(userId, id, { name: "Wohnen" })).rejects.toMatchObject({
        status: 409,
      });
    });

    it("answers 404 for a category that does not exist", async () => {
      await expect(updateCategory(userId, "nope", { name: "X" })).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  describe("deleteCategory", () => {
    let freizeit: string;
    let sonstiges: string;

    async function useCategoryEverywhere(categoryId: string) {
      await addExpense(userId, categoryId, 1000);
      await addExpense(userId, categoryId, 2550);
      await prisma.recurringRule.create({
        data: {
          userId,
          categoryId,
          type: "EXPENSE",
          amountCents: 500,
          description: "Abo",
          frequency: "MONTHLY",
          startDate: new Date(),
          nextRunDate: new Date(),
        },
      });
      await prisma.template.create({
        data: {
          userId,
          categoryId,
          type: "EXPENSE",
          name: "Vorlage",
          amountCents: 500,
          description: "Vorlage",
        },
      });
    }

    beforeEach(async () => {
      freizeit = await categoryIdOf(userId, "Freizeit");
      sonstiges = await categoryIdOf(userId, "Sonstiges");
    });

    it("deletes an unused category directly, with its budgets", async () => {
      await prisma.categoryBudget.create({
        data: { categoryId: freizeit, effectiveFrom: "2026-01", amountCents: 100 },
      });
      await deleteCategory(userId, freizeit);
      expect(await prisma.category.count({ where: { id: freizeit } })).toBe(0);
      expect(await prisma.categoryBudget.count({ where: { categoryId: freizeit } })).toBe(0);
    });

    it("answers 409 with the counts when it is in use and no target is given", async () => {
      await useCategoryEverywhere(freizeit);
      await expect(deleteCategory(userId, freizeit)).rejects.toMatchObject({
        status: 409,
        code: "CATEGORY_IN_USE",
        details: { transactionCount: 2, ruleCount: 1, templateCount: 1 },
      });
      expect(await prisma.category.count({ where: { id: freizeit } })).toBe(1);
    });

    it("moves bookings, rules and templates to the target and keeps all sums", async () => {
      await useCategoryEverywhere(freizeit);
      await addExpense(userId, sonstiges, 700);
      await prisma.categoryBudget.create({
        data: { categoryId: freizeit, effectiveFrom: "2026-01", amountCents: 100 },
      });
      const total = () =>
        prisma.transaction.aggregate({ where: { userId }, _sum: { amountCents: true } });
      const before = await total();

      await deleteCategory(userId, freizeit, sonstiges);

      expect((await total())._sum.amountCents).toBe(before._sum.amountCents);
      expect(await prisma.category.count({ where: { id: freizeit } })).toBe(0);
      expect(await prisma.categoryBudget.count({ where: { categoryId: freizeit } })).toBe(0);
      expect(await prisma.transaction.count({ where: { categoryId: sonstiges } })).toBe(3);
      expect(await prisma.recurringRule.count({ where: { categoryId: sonstiges } })).toBe(1);
      expect(await prisma.template.count({ where: { categoryId: sonstiges } })).toBe(1);
    });

    it("moves alerts to the target and removes dismissals", async () => {
      await useCategoryEverywhere(freizeit);
      const alert = await prisma.alert.create({
        data: {
          userId,
          kind: "BUDGET_EXCEEDED",
          month: "2026-10",
          categoryId: freizeit,
          payload: {},
        },
      });
      await prisma.recommendationDismissal.create({
        data: { userId, categoryId: freizeit, until: "2027-01" },
      });

      await deleteCategory(userId, freizeit, sonstiges);

      const moved = await prisma.alert.findUniqueOrThrow({ where: { id: alert.id } });
      expect(moved.categoryId).toBe(sonstiges);
      expect(await prisma.recommendationDismissal.count()).toBe(0);
    });

    it("refuses itself and a target of the other kind and changes nothing", async () => {
      await useCategoryEverywhere(freizeit);
      const gehalt = await categoryIdOf(userId, "Gehalt");

      await expect(deleteCategory(userId, freizeit, freizeit)).rejects.toMatchObject({
        status: 400,
      });
      await expect(deleteCategory(userId, freizeit, gehalt)).rejects.toMatchObject({
        status: 400,
      });
      expect(await prisma.transaction.count({ where: { categoryId: freizeit } })).toBe(2);
    });

    it("refuses an archived target", async () => {
      await useCategoryEverywhere(freizeit);
      await prisma.category.update({
        where: { id: sonstiges },
        data: { archivedAt: new Date() },
      });
      await expect(deleteCategory(userId, freizeit, sonstiges)).rejects.toMatchObject({
        status: 404,
      });
    });

    it("answers 404 for a category that does not exist", async () => {
      await expect(deleteCategory(userId, "nope")).rejects.toMatchObject({ status: 404 });
    });
  });
});
