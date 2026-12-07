import { describe, expect, it } from "vitest";
import { atBerlinTime } from "@/lib/dates";
import {
  expectedFix,
  forecastCategories,
  forecastMonths,
  goalStatus,
  projectGoals,
  stdDev,
  weightedAverage,
  type ForecastInput,
  type ForecastRule,
} from "@/server/domain/forecast";

function rule(overrides: Partial<ForecastRule> = {}): ForecastRule {
  return {
    categoryId: "wohnen",
    amountCents: 95000,
    frequency: "MONTHLY",
    startDate: atBerlinTime("2025-11-01"),
    ...overrides,
  };
}

function input(overrides: Partial<ForecastInput> = {}): ForecastInput {
  return {
    variable: new Map([["freizeit", [10000, 10000, 10000, 10000, 10000, 10000]]]),
    rules: [],
    budgets: [{ categoryId: "freizeit", effectiveFrom: "2025-11", amountCents: 12000 }],
    months: ["2026-11"],
    ...overrides,
  };
}

describe("weightedAverage", () => {
  it.each<[string, number[], number]>([
    ["weighs the latest month three times", [0, 0, 0, 0, 0, 1000], 300],
    ["weighs the oldest month once", [1000, 0, 0, 0, 0, 0], 100],
    ["uses the latest weights when there are fewer months", [0, 500], 300],
    ["is the value itself for one month", [700], 700],
    ["is 0 without data", [], 0],
  ])("%s", (_name, values, expected) => {
    expect(weightedAverage(values)).toBe(expected);
  });
});

describe("stdDev", () => {
  it.each<[number[], number]>([
    [[2, 4, 4, 4, 5, 5, 7, 9], 2],
    [[5, 5, 5], 0],
    [[5], 0],
    [[], 0],
  ])("of %j is %d", (values, expected) => {
    expect(stdDev(values)).toBe(expected);
  });
});

describe("expectedFix", () => {
  it.each<[string, ForecastRule, string, number]>([
    ["a monthly rule", rule(), "2026-11", 95000],
    [
      "a yearly rule in its month",
      rule({ frequency: "YEARLY", startDate: atBerlinTime("2026-07-15") }),
      "2027-07",
      95000,
    ],
    [
      "a yearly rule in another month",
      rule({ frequency: "YEARLY", startDate: atBerlinTime("2026-07-15") }),
      "2027-06",
      0,
    ],
    [
      "a weekly rule with five dates",
      rule({ frequency: "WEEKLY", amountCents: 1000, startDate: atBerlinTime("2026-10-01") }),
      "2026-10",
      5000,
    ],
    ["a paused rule", rule({ pausedAt: atBerlinTime("2026-10-01") }), "2026-11", 0],
    ["an ended rule", rule({ endDate: atBerlinTime("2026-10-31") }), "2026-11", 0],
    ["a rule that starts later", rule({ startDate: atBerlinTime("2027-01-01") }), "2026-12", 0],
  ])("counts %s", (_name, one, month, expected) => {
    expect(expectedFix([one], month)).toBe(expected);
  });
});

describe("forecastMonths", () => {
  it("adds fixed costs and the weighted variable average", () => {
    const [month] = forecastMonths(input({ rules: [rule()] }));
    expect(month).toMatchObject({ month: "2026-11", expectedCents: 105000 });
  });

  it("has a range of at least 5 % around steady spending", () => {
    const [month] = forecastMonths(input());
    expect(month).toMatchObject({ expectedCents: 10000, lowCents: 9500, highCents: 10500 });
  });

  it("widens the range to the standard deviation of the monthly totals", () => {
    const variable = new Map([
      ["a", [4000, 8000]],
      ["b", [4000, 8000]],
    ]);
    const [month] = forecastMonths(input({ variable }));
    // Totals 8000 and 16000 deviate by 4000; weighted 2:3 they average 12800.
    expect(month).toMatchObject({ expectedCents: 12800, lowCents: 8800, highCents: 16800 });
  });

  it("never goes below zero", () => {
    const [month] = forecastMonths(input({ variable: new Map([["a", [0, 0, 30000, 0, 0, 0]]]) }));
    expect(month!.lowCents).toBe(0);
  });

  it("compares with the budget of each month", () => {
    const budgets = [
      { categoryId: "freizeit", effectiveFrom: "2025-11", amountCents: 12000 },
      { categoryId: "freizeit", effectiveFrom: "2026-12", amountCents: 9000 },
    ];
    const months = forecastMonths(input({ budgets, months: ["2026-11", "2026-12"] }));
    expect(months).toMatchObject([
      { budgetCents: 12000, over: false, rolloverCents: 2000 },
      { budgetCents: 9000, over: true, rolloverCents: 0 },
    ]);
  });

  it("is zero without history and rules", () => {
    const [month] = forecastMonths(input({ variable: new Map() }));
    expect(month).toMatchObject({ expectedCents: 0, lowCents: 0, highCents: 0 });
  });
});

describe("forecastCategories", () => {
  it("averages fixed and variable costs per category over the months", () => {
    const yearly = rule({
      categoryId: "freizeit",
      amountCents: 3000,
      frequency: "YEARLY",
      startDate: atBerlinTime("2025-12-01"),
    });
    const result = forecastCategories(
      input({ rules: [yearly], months: ["2026-11", "2026-12", "2027-01"] }),
    );
    expect(result.get("freizeit")).toEqual({
      expectedCents: 11000,
      lowCents: 10450,
      highCents: 11550,
    });
  });

  it("includes a category that only has fixed costs", () => {
    const result = forecastCategories(input({ variable: new Map(), rules: [rule()] }));
    expect(result.get("wohnen")).toMatchObject({ expectedCents: 95000 });
  });
});

describe("projectGoals", () => {
  const months = ["2026-11", "2026-12", "2027-01"].map((month) => ({
    month,
    rolloverCents: 1000,
    lowRolloverCents: 500,
    highRolloverCents: 2000,
  }));
  const goal = (overrides = {}) => ({
    id: "g",
    sharePct: 100,
    currentCents: 0,
    targetCents: 10000,
    targetMonth: "2027-01",
    ...overrides,
  });

  it("adds the share of every rollover, with a lower and an upper course", () => {
    const [result] = projectGoals([goal()], months, "2026-10");
    expect(result!.months).toEqual([
      { month: "2026-11", expectedCents: 1000, lowCents: 500, highCents: 2000 },
      { month: "2026-12", expectedCents: 2000, lowCents: 1000, highCents: 4000 },
      { month: "2027-01", expectedCents: 3000, lowCents: 1500, highCents: 6000 },
    ]);
    expect(result!.projectedAtTargetDateCents).toBe(3000);
  });

  it("names the first month in which the target is reached", () => {
    const [result] = projectGoals([goal({ targetCents: 2000 })], months, "2026-10");
    expect(result!.projectedReachMonth).toBe("2026-12");
  });

  it("has no month when the target is not reached in time", () => {
    const [result] = projectGoals([goal()], months, "2026-10");
    expect(result!.projectedReachMonth).toBeNull();
  });

  it("names the running month for a goal that is reached already", () => {
    const [result] = projectGoals([goal({ currentCents: 10000 })], months, "2026-10");
    expect(result!.projectedReachMonth).toBe("2026-10");
  });

  it("passes the share of a reached goal on", () => {
    const small = goal({ id: "small", sharePct: 50, targetCents: 500 });
    const large = goal({ id: "large", sharePct: 50 });
    const results = projectGoals([small, large], months, "2026-10");
    expect(results.map((result) => result.months.map((entry) => entry.expectedCents))).toEqual([
      [500, 500, 500],
      [500, 1500, 2500],
    ]);
  });

  it("extends the average pace for a target after the last month", () => {
    const [result] = projectGoals([goal({ targetMonth: "2027-03" })], months, "2026-10");
    expect(result!.projectedAtTargetDateCents).toBe(5000);
  });

  it("takes the balance of today for a target date that has passed", () => {
    const [result] = projectGoals(
      [goal({ currentCents: 700, targetMonth: "2026-09" })],
      months,
      "2026-10",
    );
    expect(result!.projectedAtTargetDateCents).toBe(700);
  });
});

describe("goalStatus", () => {
  it.each([
    ["2027-04", "2027-06", "ON_TRACK"],
    ["2027-06", "2027-06", "ON_TRACK"],
    ["2027-07", "2027-06", "TIGHT"],
    ["2027-08", "2027-06", "TIGHT"],
    ["2027-09", "2027-06", "LATE"],
    ["2027-10", "2027-06", "LATE"],
    [null, "2027-06", "LATE"],
  ])("reached in %s with target %s is %s", (reach, target, expected) => {
    expect(goalStatus(reach, target)).toBe(expected);
  });
});
