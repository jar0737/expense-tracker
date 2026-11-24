import { describe, expect, it } from "vitest";
import {
  percentile,
  recommendBudgets,
  type RecommendationCategory,
} from "@/server/domain/recommendations";

function category(
  name: string,
  budgetCents: number,
  spentCents: number[],
  overrides: Partial<RecommendationCategory> = {},
): RecommendationCategory {
  return {
    id: name.toLowerCase(),
    name,
    currentCents: budgetCents,
    months: spentCents.map((spent) => ({ spentCents: spent, budgetCents })),
    ...overrides,
  };
}

const FREIZEIT = category("Freizeit", 20000, [23200, 18400, 23600, 19800, 19400, 22892]);
const SONSTIGES = category("Sonstiges", 16000, [7800, 8320, 7030, 8200, 13000, 8450]);
const GESUNDHEIT = category("Gesundheit", 8000, [3000, 4500, 4500, 3500, 5800, 4000]);

describe("percentile", () => {
  it.each<[number[], number, number]>([
    [[1, 2, 3, 4, 5], 0.75, 4],
    [[5, 1, 3], 0.5, 3],
    [[10, 20], 0.75, 17.5],
    [[7], 0.75, 7],
  ])("of %j at %d is %d", (values, share, expected) => {
    expect(percentile(values, share)).toBe(expected);
  });
});

describe("recommendBudgets", () => {
  it("raises a budget that was exceeded in 3 of 6 months, rounded up to 10 €", () => {
    const { items } = recommendBudgets([FREIZEIT]);
    expect(items).toEqual([
      {
        categoryId: "freizeit",
        name: "Freizeit",
        kind: "RAISE",
        currentCents: 20000,
        proposedCents: 24000,
        deltaCents: 4000,
        reason: "Freizeit lag in 3 der letzten 6 Monate über Budget.",
      },
    ]);
  });

  it("lowers a budget that is used less than 60 %, rounded up to 10 €", () => {
    const { items } = recommendBudgets([SONSTIGES]);
    expect(items).toEqual([
      {
        categoryId: "sonstiges",
        name: "Sonstiges",
        kind: "LOWER",
        currentCents: 16000,
        proposedCents: 10000,
        deltaCents: -6000,
        reason: "Sonstiges nutzt im Schnitt nur 55 % des Budgets.",
      },
    ]);
  });

  it.each<[string, RecommendationCategory]>([
    ["exceeded in 2 months only", category("A", 10000, [11000, 11000, 9000, 9000, 9000, 9000])],
    ["used 60 % exactly", category("A", 10000, [6000, 6000, 6000, 6000, 6000, 6000])],
    ["spent exactly the budget", category("A", 10000, [10000, 10000, 10000, 10000, 10000, 10000])],
    ["without any budget", category("A", 0, [5000, 5000, 5000, 5000, 5000, 5000])],
    ["already raised far enough", { ...FREIZEIT, currentCents: 24000 }],
    ["already lowered far enough", { ...SONSTIGES, currentCents: 10000 }],
  ])("leaves a budget alone that was %s", (_name, one) => {
    expect(recommendBudgets([one]).items).toEqual([]);
  });

  it("does not round a full ten up", () => {
    const { items } = recommendBudgets([category("A", 10000, [15000, 15000, 15000])]);
    expect(items[0]!.proposedCents).toBe(15000);
  });

  it("pays a raise from the largest cut and leaves the monthly budget as it is", () => {
    const { balance } = recommendBudgets([FREIZEIT, GESUNDHEIT, SONSTIGES]);
    expect(balance).toEqual({
      raiseCents: 4000,
      lowerCents: 9000,
      missingCents: 0,
      freedCents: 5000,
      netCents: -5000,
      moves: [{ fromCategoryId: "sonstiges", toCategoryId: "freizeit", amountCents: 4000 }],
      items: [
        { categoryId: "freizeit", amountCents: 24000 },
        { categoryId: "sonstiges", amountCents: 12000 },
      ],
    });
  });

  it("names what is missing when the cuts do not cover the raises", () => {
    const { balance } = recommendBudgets([
      category("Teuer", 10000, [25000, 25000, 25000]),
      GESUNDHEIT,
    ]);
    expect(balance).toMatchObject({
      raiseCents: 15000,
      lowerCents: 3000,
      missingCents: 12000,
      freedCents: 0,
      netCents: 12000,
      moves: [{ fromCategoryId: "gesundheit", toCategoryId: "teuer", amountCents: 3000 }],
      items: [
        { categoryId: "teuer", amountCents: 25000 },
        { categoryId: "gesundheit", amountCents: 5000 },
      ],
    });
  });

  it("takes from several cuts for one raise", () => {
    const { balance } = recommendBudgets([
      category("Teuer", 10000, [18000, 18000, 18000]),
      SONSTIGES,
      GESUNDHEIT,
    ]);
    expect(balance.moves).toEqual([
      { fromCategoryId: "sonstiges", toCategoryId: "teuer", amountCents: 6000 },
      { fromCategoryId: "gesundheit", toCategoryId: "teuer", amountCents: 2000 },
    ]);
  });

  it("has an empty balance without recommendations", () => {
    expect(recommendBudgets([]).balance).toEqual({
      raiseCents: 0,
      lowerCents: 0,
      missingCents: 0,
      freedCents: 0,
      netCents: 0,
      moves: [],
      items: [],
    });
  });
});
