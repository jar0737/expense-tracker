import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { atBerlinTime } from "@/lib/dates";
import { prisma } from "@/server/db";
import {
  getCategoryChange,
  getDailyVariable,
  getMonthSeries,
  getWeekdayAverages,
} from "@/server/services/analytics";
import { getDashboard } from "@/server/services/dashboard";
import { createRecurringRule } from "@/server/services/recurring";
import { seedDemoData } from "../../../prisma/seed";
import { resetDb } from "../../helpers/db";
import { addBudget, addExpense, categoryIdOf, createUser } from "../../helpers/fixtures";

const OCTOBER_NOW = atBerlinTime("2026-10-12");

/** Replaces random ids and keeps everything else, so the snapshot stays stable across seed runs. */
function withoutIds(value: unknown): unknown {
  return JSON.parse(
    JSON.stringify(value, (key, entry) =>
      ["id", "categoryId", "transactionIds"].includes(key) ? "<id>" : entry,
    ),
  );
}

describe("dashboard and analytics", () => {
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

    beforeEach(() => {
      vi.useFakeTimers({ now: OCTOBER_NOW, toFake: ["Date"] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("has the totals from the mockup", async () => {
      const { totals } = await getDashboard(userId, "2026-10");
      expect(totals).toEqual({
        incomeCents: 367000,
        expenseCents: 176847,
        budgetCents: 210000,
        remainingCents: 33153,
        utilizationPct: 84,
      });
    });

    it("has the burn chart and projection from the mockup", async () => {
      const { burn, daysInMonth, today, isCurrent } = await getDashboard(userId, "2026-10");
      expect(today).toBe("2026-10-12");
      expect(isCurrent).toBe(true);
      expect(daysInMonth).toBe(31);
      expect(burn.cumulative).toHaveLength(12);
      expect(burn.cumulative[0]).toBe(108898);
      expect(burn.cumulative[1]).toBe(113858);
      expect(burn.cumulative[11]).toBe(176847);
      expect(burn).toMatchObject({
        planStartCents: 108898,
        dailyPaceCents: 2460,
        projectedEndCents: 223587,
        projectedOverCents: 13587,
      });
    });

    it("has the deltas from the API example", async () => {
      const { deltas } = await getDashboard(userId, "2026-10");
      expect(deltas).toEqual({ incomePct: 0, expensePct: -1.1, balancePct: 1 });
    });

    it("has 12 months of sparklines ending in the month", async () => {
      const { sparklines } = await getDashboard(userId, "2026-10");
      expect(sparklines.income).toEqual([
        325000, 325000, 348000, 325000, 325000, 351000, 325000, 342000, 367000, 325000, 367000,
        367000,
      ]);
      expect(sparklines.expense[0]).toBe(190200);
      expect(sparklines.expense[11]).toBe(176847);
      expect(sparklines.balance[11]).toBe(190153);
    });

    it("has categories, the 6 newest bookings and the main goal", async () => {
      const dashboard = await getDashboard(userId, "2026-10");
      expect(dashboard.categories.find((c) => c.name === "Freizeit")).toMatchObject({
        color: "#C98500",
        budgetCents: 20000,
        spentCents: 23150,
        utilizationPct: 116,
        status: "OVER",
        sharePct: 13,
      });
      expect(dashboard.recent).toHaveLength(6);
      expect(dashboard.recent[0]?.description).toBe("REWE Wocheneinkauf");
      expect(dashboard.goal).toMatchObject({
        name: "Notgroschen",
        currentCents: 314000,
        targetCents: 500000,
        targetDate: "2027-06-30",
        lastTransferCents: 21868,
      });
      expect(dashboard.alerts.map((alert) => alert.kind)).toEqual([
        "ANOMALY",
        "BUDGET_EXCEEDED",
        "BUDGET_THRESHOLD",
      ]);
    });

    it("stays the same as a whole", async () => {
      expect(withoutIds(await getDashboard(userId, "2026-10"))).toMatchSnapshot();
    });

    it("treats a past month as complete", async () => {
      const { today, isCurrent, burn } = await getDashboard(userId, "2026-09");
      expect(today).toBe("2026-09-30");
      expect(isCurrent).toBe(false);
      expect(burn.cumulative).toHaveLength(30);
      expect(burn.cumulative[29]).toBe(178760);
      expect(burn.projectedEndCents).toBe(178760);
    });

    describe("analytics", () => {
      it("changes Freizeit by +18 % and Sonstiges by -35 % in September", async () => {
        const { categories, previousMonth } = await getCategoryChange(userId, "2026-09");
        expect(previousMonth).toBe("2026-08");
        const change = (name: string) => categories.find((c) => c.name === name)?.changePct;
        expect(change("Freizeit")).toBe(18);
        expect(change("Sonstiges")).toBe(-35);
        expect(change("Wohnen")).toBe(0);
      });

      it("adds weekday and day values up to the variable expenses of September", async () => {
        const variable = await prisma.transaction.aggregate({
          where: { userId, month: "2026-09", type: "EXPENSE", recurringRuleId: null },
          _sum: { amountCents: true },
        });
        const expected = variable._sum.amountCents!;
        expect(expected).toBe(64973);

        const daily = await getDailyVariable(userId, "2026-09");
        expect(daily.days).toHaveLength(30);
        expect(daily.totalCents).toBe(expected);

        const { weekdays } = await getWeekdayAverages(userId, "2026-09");
        expect(weekdays.reduce((sum, entry) => sum + entry.totalCents, 0)).toBe(expected);
        expect(weekdays.reduce((sum, entry) => sum + entry.dayCount, 0)).toBe(30);
      });

      it("counts only days so far in the running month", async () => {
        const { weekdays } = await getWeekdayAverages(userId, "2026-10");
        expect(weekdays.reduce((sum, entry) => sum + entry.dayCount, 0)).toBe(12);
      });

      it("marks the running month and gives it no rollover", async () => {
        const series = await getMonthSeries(userId, 3);
        expect(series.months.map((entry) => entry.month)).toEqual([
          "2026-08",
          "2026-09",
          "2026-10",
        ]);
        expect(series.months[2]).toMatchObject({ isCurrent: true, rolloverCents: null });
        expect(series.months[1]).toMatchObject({
          isCurrent: false,
          hasData: true,
          rolloverCents: 31240,
          incomeCents: 367000,
          expenseCents: 178760,
          budgetCents: 210000,
          balanceCents: 188240,
        });
      });

      it("starts at the first month with data when more are requested", async () => {
        const series = await getMonthSeries(userId, 24);
        expect(series.requestedCount).toBe(24);
        expect(series.availableCount).toBe(12);
        expect(series.months[0]?.month).toBe("2025-11");
      });

      it("sums up closed months only", async () => {
        const series = await getMonthSeries(userId, 12);
        expect(series.highestExpenseMonth).toEqual({ month: "2025-12", expenseCents: 226400 });
        expect(series.rolloverTotalCents).toBe(168940);
        expect(series.averageExpenseCents).toBe(Math.round(2166160 / 11));
      });
    });
  });

  describe("edge cases", () => {
    let userId: string;
    let freizeit: string;

    beforeEach(async () => {
      await resetDb();
      userId = await createUser();
      freizeit = await categoryIdOf(userId, "Freizeit");
    });

    it("works for a new user without any data", async () => {
      const dashboard = await getDashboard(userId, "2026-10", OCTOBER_NOW);
      expect(dashboard.totals).toMatchObject({ expenseCents: 0, utilizationPct: 0 });
      expect(dashboard.deltas).toEqual({ incomePct: null, expensePct: null, balancePct: null });
      expect(dashboard.goal).toBeNull();
      expect(dashboard.recent).toEqual([]);
      expect(dashboard.burn).toMatchObject({ dailyPaceCents: 0, projectedEndCents: 0 });

      const series = await getMonthSeries(userId, 6, OCTOBER_NOW);
      expect(series).toMatchObject({ requestedCount: 6, availableCount: 0, months: [] });
      expect(series.highestExpenseMonth).toBeNull();
    });

    it("uses the running month's pace when no month is closed yet", async () => {
      await addExpense(userId, freizeit, 12000, "2026-10-05");
      const { burn } = await getDashboard(userId, "2026-10", OCTOBER_NOW);
      expect(burn.dailyPaceCents).toBe(1000);
      expect(burn.projectedEndCents).toBe(12000 + 19 * 1000);
    });

    it("adds rules still due this month, once each", async () => {
      await createRecurringRule(
        userId,
        {
          type: "EXPENSE",
          amountCents: 5000,
          description: "Später fällig",
          categoryId: freizeit,
          frequency: "MONTHLY",
          startDate: "2026-09-20",
        },
        atBerlinTime("2026-09-21"),
      );
      const { burn } = await getDashboard(userId, "2026-10", OCTOBER_NOW);
      expect(burn.projectedEndCents - (burn.cumulative.at(-1) ?? 0)).toBe(
        5000 + 19 * burn.dailyPaceCents,
      );
    });

    it("creates due recurring bookings when the dashboard loads", async () => {
      await createRecurringRule(
        userId,
        {
          type: "EXPENSE",
          amountCents: 700,
          description: "Abo",
          categoryId: freizeit,
          frequency: "MONTHLY",
          startDate: "2026-09-05",
        },
        atBerlinTime("2026-09-06"),
      );
      expect(await prisma.transaction.count({ where: { userId } })).toBe(1);
      const { totals } = await getDashboard(userId, "2026-10", OCTOBER_NOW);
      expect(totals.expenseCents).toBe(700);
      expect(await prisma.transaction.count({ where: { userId } })).toBe(2);
    });

    it("shows a category as new when the month before had nothing", async () => {
      await addExpense(userId, freizeit, 500, "2026-10-05");
      const { categories } = await getCategoryChange(userId, "2026-10");
      expect(categories.find((c) => c.name === "Freizeit")?.changePct).toBeNull();
    });

    it("marks a month in the series without bookings", async () => {
      await addExpense(userId, freizeit, 500, "2026-08-05");
      await addExpense(userId, freizeit, 500, "2026-10-05");
      const { months } = await getMonthSeries(userId, 3, OCTOBER_NOW);
      expect(months.map((entry) => entry.hasData)).toEqual([true, false, true]);
    });

    it("assigns bookings near midnight to the Berlin day", async () => {
      await prisma.transaction.create({
        data: {
          userId,
          categoryId: freizeit,
          type: "EXPENSE",
          amountCents: 900,
          description: "Kurz nach Mitternacht",
          bookedAt: new Date("2026-10-10T22:30:00Z"),
          month: "2026-10",
        },
      });
      const { days } = await getDailyVariable(userId, "2026-10");
      expect(days[10]).toBe(900);
      expect(days[9]).toBe(0);
    });
  });

  it("expects no rollover from a month without bookings, like the month close", async () => {
    await resetDb();
    const userId = await createUser();
    const categoryId = await categoryIdOf(userId, "Freizeit");
    await addBudget(categoryId, 10000, "2026-01");
    await addExpense(userId, categoryId, 4000, "2026-07-02");
    await addExpense(userId, categoryId, 4000, "2026-09-02");

    const { months } = await getMonthSeries(userId, 4, OCTOBER_NOW);

    expect(months.map((entry) => [entry.month, entry.rolloverCents])).toEqual([
      ["2026-07", 6000],
      ["2026-08", 0],
      ["2026-09", 6000],
      ["2026-10", null],
    ]);
  });
});
