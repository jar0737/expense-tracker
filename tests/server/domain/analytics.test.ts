import { describe, expect, it } from "vitest";
import {
  categoryChange,
  cumulativeByDay,
  dailyPace,
  monthTotals,
  percentDelta,
  planLine,
  projectMonthEnd,
  sparkline,
  weekdayAverages,
} from "@/server/domain/analytics";

describe("monthTotals", () => {
  it("adds up by type and derives remaining and utilization", () => {
    const totals = monthTotals(
      [
        { type: "INCOME", amountCents: 1000 },
        { type: "EXPENSE", amountCents: 300 },
        { type: "EXPENSE", amountCents: 200 },
      ],
      800,
    );
    expect(totals).toEqual({
      incomeCents: 1000,
      expenseCents: 500,
      budgetCents: 800,
      remainingCents: 300,
      utilizationPct: 63,
    });
  });

  it("lets the remainder go negative", () => {
    const totals = monthTotals([{ type: "EXPENSE", amountCents: 900 }], 800);
    expect(totals.remainingCents).toBe(-100);
    expect(totals.utilizationPct).toBe(113);
  });

  it("copes with no bookings and no budget", () => {
    expect(monthTotals([], 0)).toMatchObject({ remainingCents: 0, utilizationPct: 0 });
  });
});

describe("cumulativeByDay", () => {
  it("runs up to today, also over days without bookings", () => {
    const expenses = [
      { day: 1, amountCents: 100 },
      { day: 3, amountCents: 50 },
      { day: 3, amountCents: 25 },
    ];
    expect(cumulativeByDay(expenses, 4)).toEqual([100, 100, 175, 175]);
  });

  it("ignores later days", () => {
    expect(cumulativeByDay([{ day: 5, amountCents: 100 }], 3)).toEqual([0, 0, 0]);
  });

  it("is empty for a month that has not started", () => {
    expect(cumulativeByDay([], 0)).toEqual([]);
  });
});

describe("planLine", () => {
  it("runs straight from the fixed costs to the budget", () => {
    expect(planLine(100, 400, 4)).toEqual([100, 200, 300, 400]);
  });

  it("rounds to whole cents", () => {
    expect(planLine(0, 100, 4)).toEqual([0, 33, 67, 100]);
  });
});

describe("projectMonthEnd", () => {
  const input = {
    cumulativeToday: 176847,
    openFixCents: 0,
    remainingDays: 19,
    dailyPaceCents: 2460,
    budgetCents: 210000,
  };

  it("adds pace and open fixed costs", () => {
    expect(projectMonthEnd(input)).toEqual({
      projectedEndCents: 223587,
      projectedOverCents: 13587,
    });
    expect(projectMonthEnd({ ...input, openFixCents: 1000 }).projectedEndCents).toBe(224587);
  });

  it("reports no excess under budget", () => {
    expect(projectMonthEnd({ ...input, budgetCents: 300000 }).projectedOverCents).toBe(0);
  });
});

describe("dailyPace", () => {
  it("weights by the length of the months", () => {
    expect(
      dailyPace([
        { variableCents: 3100, days: 31 },
        { variableCents: 6000, days: 30 },
      ]),
    ).toBe(149);
  });

  it("is 0 without days", () => {
    expect(dailyPace([])).toBe(0);
  });
});

describe("weekdayAverages", () => {
  // October 2026 starts on a Thursday.
  it("sorts days into weekdays, Monday first", () => {
    const result = weekdayAverages([100, 200, 300, 400], "2026-10");
    expect(result.map((entry) => entry.weekday)).toEqual([
      "Mo",
      "Di",
      "Mi",
      "Do",
      "Fr",
      "Sa",
      "So",
    ]);
    expect(result[3]).toEqual({ weekday: "Do", totalCents: 100, dayCount: 1, averageCents: 100 });
    expect(result[6]).toEqual({ weekday: "So", totalCents: 400, dayCount: 1, averageCents: 400 });
    expect(result[0]).toEqual({ weekday: "Mo", totalCents: 0, dayCount: 0, averageCents: 0 });
  });

  it("averages over the occurrences of the weekday", () => {
    const values = new Array(31).fill(0);
    values[0] = 100; // Thursday
    values[7] = 200; // Thursday
    const thursday = weekdayAverages(values, "2026-10")[3];
    expect(thursday).toMatchObject({ dayCount: 5, totalCents: 300, averageCents: 60 });
  });

  it("refuses more values than days", () => {
    expect(() => weekdayAverages(new Array(31).fill(0), "2026-11")).toThrow(RangeError);
  });
});

describe("categoryChange", () => {
  it.each([
    [118, 100, 18],
    [65, 100, -35],
    [100, 100, 0],
    [0, 100, -100],
    [100, 0, null],
    [0, 0, null],
    [1000, 1001, 0],
  ])("%i against %i is %j", (current, previous, expected) => {
    expect(categoryChange(current, previous)).toBe(expected);
  });
});

describe("percentDelta", () => {
  it.each([
    [176847, 178760, -1.1],
    [190153, 188240, 1],
    [367000, 367000, 0],
    [100, 0, null],
    [50, -100, 150],
    [-50, 100, -150],
  ])("%i against %i is %j", (current, previous, expected) => {
    expect(percentDelta(current, previous)).toBe(expected);
  });
});

describe("sparkline", () => {
  it("passes the values through in a copy", () => {
    const values = [1, 5, 2];
    const result = sparkline(values);
    expect(result).toEqual(values);
    expect(result).not.toBe(values);
  });
});
