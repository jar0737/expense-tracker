import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addMonths, atBerlinTime } from "@/lib/dates";
import { prisma } from "@/server/db";
import { getDashboard } from "@/server/services/dashboard";
import { getForecast } from "@/server/services/forecast";
import { listGoals } from "@/server/services/goals";
import {
  applyRecommendations,
  dismissRecommendation,
  getRecommendations,
} from "@/server/services/recommendations";
import { seedDemoData } from "../../../prisma/seed";
import { resetDb } from "../../helpers/db";
import { addBudget, addExpense, addGoal, categoryIdOf, createUser } from "../../helpers/fixtures";

const NOW = atBerlinTime("2026-10-12");

describe("forecast and recommendations", () => {
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe("with demo data on 12.10.2026", () => {
    let userId: string;

    beforeAll(async () => {
      await resetDb();
      userId = await seedDemoData();
    }, 60_000);

    it.each([3, 6, 12])("covers %i months from November on", async (count) => {
      const { months } = await getForecast(userId, count, NOW);
      expect(months.map((entry) => entry.month)).toEqual(
        Array.from({ length: count }, (_, index) => addMonths("2026-11", index)),
      );
    });

    it("has a range of at least 5 % in every month", async () => {
      const { months } = await getForecast(userId, 12, NOW);
      for (const { expectedCents, lowCents, highCents } of months) {
        expect(highCents - expectedCents).toBeGreaterThanOrEqual(Math.floor(expectedCents * 0.05));
        expect(expectedCents - lowCents).toBeGreaterThanOrEqual(Math.floor(expectedCents * 0.05));
      }
    });

    it("has the car insurance in July only", async () => {
      const { months } = await getForecast(userId, 12, NOW);
      const expected = new Map(months.map((entry) => [entry.month, entry.expectedCents]));
      expect(expected.get("2027-07")! - expected.get("2027-06")!).toBe(24879);
      expect(expected.get("2027-08")).toBe(expected.get("2027-06"));
    });

    it("sums up the months and names those over budget", async () => {
      const { months, summary } = await getForecast(userId, 12, NOW);
      const total = months.reduce((sum, entry) => sum + entry.expectedCents, 0);
      expect(summary.expectedTotalCents).toBe(total);
      expect(summary.averageExpectedCents).toBe(Math.round(total / 12));
      expect(summary.overMonths).toEqual(
        months.filter((entry) => entry.over).map((entry) => entry.month),
      );
      expect(summary.savingsTodayCents).toBe(362000);
      expect(summary.savingsEndCents).toBeGreaterThan(362000);
    });

    it("compares each category with its budget", async () => {
      const { categories } = await getForecast(userId, 3, NOW);
      expect(categories.map((category) => category.name)).toEqual([
        "Wohnen",
        "Lebensmittel",
        "Mobilität",
        "Freizeit",
        "Abos & Verträge",
        "Gesundheit",
        "Sonstiges",
      ]);
      expect(categories[0]).toMatchObject({
        budgetCents: 95000,
        expectedCents: 95000,
        differenceCents: 0,
      });
      const freizeit = categories[3]!;
      expect(freizeit.differenceCents).toBe(freizeit.expectedCents - 20000);
    });

    it("does not reach the Notgroschen within 12 months and calls it late", async () => {
      const { goals } = await getForecast(userId, 12, NOW);
      const goal = goals.find((candidate) => candidate.name === "Notgroschen")!;
      expect(goal).toMatchObject({
        // Status by reach month as in the mockups: not reached in the forecast is late.
        status: "LATE",
        projectedAtTargetDateCents: 420616,
        // Not within the 12 months of SPEC 3.5; the mockup's October 2027 does not follow from
        // its own monthly totals. See DECISIONS.md.
        projectedReachMonth: null,
      });
      expect(goal.months).toHaveLength(12);
      expect(goal.months[0]!.month).toBe("2026-11");
      expect(goal.months.at(-1)!.expectedCents).toBe(460597);
    });

    it("names a month for a goal that is reached within 12 months", async () => {
      const small = await addGoal(userId, "Klein", { sharePct: 100, targetCents: 20000 });
      const { goals } = await getForecast(userId, 12, NOW);
      await prisma.savingsGoal.delete({ where: { id: small } });
      // Half of 190,38 € a month: 95,19 €, 190,38 €, then 285,57 €.
      expect(goals.find((goal) => goal.id === small)!.projectedReachMonth).toBe("2027-01");
    });

    it("projects the same for a short horizon, only with fewer months shown", async () => {
      const [short, long] = await Promise.all([
        getForecast(userId, 3, NOW),
        getForecast(userId, 12, NOW),
      ]);
      expect(short.goals[0]!.months).toEqual(long.goals[0]!.months.slice(0, 3));
      expect(short.goals[0]!.projectedReachMonth).toBe(long.goals[0]!.projectedReachMonth);
    });

    it("says how many months it is based on, with the disclaimer", async () => {
      expect(await getForecast(userId, 3, NOW)).toMatchObject({
        basedOnMonths: 6,
        disclaimer: "Hochrechnung aus deinen bisherigen Buchungen, keine Finanzberatung.",
      });
    });

    it("fills the fields of the goals and the dashboard", async () => {
      const { goals } = await getForecast(userId, 12, NOW);
      const { items } = await listGoals(userId, NOW);
      expect(items[0]).toMatchObject({
        projectedAtTargetDateCents: goals[0]!.projectedAtTargetDateCents,
        projectedReachMonth: goals[0]!.projectedReachMonth,
        status: goals[0]!.status,
      });
      const dashboard = await getDashboard(userId, "2026-10", NOW);
      expect(dashboard.goal!.projectedReachMonth).toBe(goals[0]!.projectedReachMonth);
    });

    it("recommends raising Freizeit and lowering Sonstiges, balanced with 40 €", async () => {
      const { items, balance, reason } = await getRecommendations(userId, NOW);
      const [freizeit, sonstiges] = await Promise.all([
        categoryIdOf(userId, "Freizeit"),
        categoryIdOf(userId, "Sonstiges"),
      ]);
      expect(reason).toBeNull();
      expect(items).toContainEqual(
        expect.objectContaining({
          categoryId: freizeit,
          kind: "RAISE",
          proposedCents: 24000,
          reason: "Freizeit lag in 3 der letzten 6 Monate über Budget.",
        }),
      );
      expect(items).toContainEqual(
        expect.objectContaining({
          categoryId: sonstiges,
          kind: "LOWER",
          reason: "Sonstiges nutzt im Schnitt nur 55 % des Budgets.",
        }),
      );
      expect(balance.moves).toEqual([
        { fromCategoryId: sonstiges, toCategoryId: freizeit, amountCents: 4000 },
      ]);
      expect(balance.missingCents).toBe(0);
    });
  });

  describe("with own data", () => {
    let userId: string;
    let categoryId: string;

    beforeEach(async () => {
      await resetDb();
      userId = await createUser();
      categoryId = await categoryIdOf(userId, "Freizeit");
      await addBudget(categoryId, 10000, "2026-01");
    });

    const spend = async (cents: number, ...months: string[]) => {
      for (const month of months) await addExpense(userId, categoryId, cents, `${month}-05`);
    };

    it("works for an account without any booking", async () => {
      await addGoal(userId, "Ziel");
      const forecast = await getForecast(userId, 3, NOW);
      expect(forecast.basedOnMonths).toBe(0);
      expect(forecast.months.every((entry) => entry.expectedCents === 0)).toBe(true);
      expect(forecast.goals).toMatchObject([
        { months: [], projectedAtTargetDateCents: null, projectedReachMonth: null, status: null },
      ]);
      expect(forecast.summary.savingsEndCents).toBeNull();
    });

    it("leaves the running month out of the history", async () => {
      await spend(4000, "2026-09");
      await spend(90000, "2026-10");
      const { months, basedOnMonths } = await getForecast(userId, 3, NOW);
      expect(basedOnMonths).toBe(1);
      expect(months[0]!.expectedCents).toBe(4000);
    });

    it("skips months without bookings instead of counting them as zero", async () => {
      await spend(4000, "2026-06", "2026-09");
      const { months, basedOnMonths } = await getForecast(userId, 3, NOW);
      expect(basedOnMonths).toBe(2);
      expect(months[0]!.expectedCents).toBe(4000);
    });

    it("counts what the running month will probably leave over", async () => {
      // 3 € a day in closed months, so October ends at about 12 × 0 + 19 × 1,33 €.
      await spend(4000, "2026-07", "2026-08", "2026-09");
      await addGoal(userId, "Ziel", { targetCents: 100000 });
      const { goals, months } = await getForecast(userId, 3, NOW);
      const firstMonth = goals[0]!.months[0]!.expectedCents;
      expect(firstMonth).toBeGreaterThan(months[0]!.rolloverCents);
    });

    it("has no recommendations before three closed months", async () => {
      await spend(20000, "2026-08", "2026-09");
      expect(await getRecommendations(userId, NOW)).toMatchObject({
        items: [],
        reason: "Für Empfehlungen braucht es mindestens 3 abgeschlossene Monate.",
      });
    });

    it("leaves a dismissed category out for three months", async () => {
      await spend(20000, "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12");
      const categories = async (day: string) =>
        (await getRecommendations(userId, atBerlinTime(day))).items.length;
      expect(await categories("2026-10-12")).toBe(1);

      expect(await dismissRecommendation(userId, categoryId, NOW)).toEqual({
        categoryId,
        until: "2027-01",
      });

      expect(await categories("2026-10-12")).toBe(0);
      expect(await categories("2026-12-31")).toBe(0);
      expect(await categories("2027-01-01")).toBe(1);
    });

    it("can be dismissed again", async () => {
      await dismissRecommendation(userId, categoryId, NOW);
      await dismissRecommendation(userId, categoryId, atBerlinTime("2026-12-01"));
      expect(await prisma.recommendationDismissal.findMany()).toMatchObject([{ until: "2027-03" }]);
    });

    it("applies from next month on and leaves the running month alone", async () => {
      const result = await applyRecommendations(userId, [{ categoryId, amountCents: 24000 }], NOW);
      expect(result.month).toBe("2026-11");
      expect(
        await prisma.categoryBudget.findMany({
          where: { categoryId },
          orderBy: { effectiveFrom: "asc" },
          select: { effectiveFrom: true, amountCents: true },
        }),
      ).toEqual([
        { effectiveFrom: "2026-01", amountCents: 10000 },
        { effectiveFrom: "2026-11", amountCents: 24000 },
      ]);
    });

    it("no longer recommends what was applied", async () => {
      await spend(20000, "2026-07", "2026-08", "2026-09");
      const { items } = await getRecommendations(userId, NOW);
      await applyRecommendations(
        userId,
        items.map((item) => ({ categoryId: item.categoryId, amountCents: item.proposedCents })),
        NOW,
      );
      expect((await getRecommendations(userId, NOW)).items).toEqual([]);
    });
  });
});
