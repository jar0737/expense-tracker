import { describe, expect, it } from "vitest";
import { computeRollover, distribute, type RolloverGoal } from "@/server/domain/rollover";

function goal(id: string, sharePct: number, reached = false): RolloverGoal {
  return { id, sharePct, currentCents: reached ? 100 : 0, targetCents: 100 };
}

function amounts(rolloverCents: number, goals: RolloverGoal[]) {
  return Object.fromEntries(
    distribute(rolloverCents, goals).map(({ goalId, amountCents }) => [goalId, amountCents]),
  );
}

describe("computeRollover", () => {
  it.each([
    [210000, 178760, 31240],
    [210000, 210000, 0],
    [210000, 218700, 0],
    [0, 500, 0],
  ])("budget %i and expenses %i leave %i", (budget, expenses, expected) => {
    expect(computeRollover(budget, expenses)).toBe(expected);
  });
});

describe("distribute", () => {
  it.each<[string, number, RolloverGoal[], Record<string, number>]>([
    ["splits September 70/30", 31240, [goal("a", 70), goal("b", 30)], { a: 21868, b: 9372 }],
    [
      "gives the rounding remainder to the highest share",
      100,
      [goal("a", 33), goal("b", 34), goal("c", 33)],
      { a: 33, b: 34, c: 33 },
    ],
    [
      "gives 1 cent to the highest of three",
      1,
      [goal("a", 30), goal("b", 40), goal("c", 30)],
      { b: 1 },
    ],
    ["gives the remainder to the first on a tie", 1, [goal("a", 50), goal("b", 50)], { a: 1 }],
    [
      "passes the share of a reached goal on proportionally",
      1000,
      [goal("a", 50, true), goal("b", 30), goal("c", 20)],
      { b: 600, c: 400 },
    ],
    [
      "splits evenly when only goals without a share are left",
      100,
      [goal("a", 100, true), goal("b", 0), goal("c", 0)],
      { b: 50, c: 50 },
    ],
    ["leaves out goals that get nothing", 100, [goal("a", 100), goal("b", 0)], { a: 100 }],
    ["distributes nothing without goals", 500, [], {}],
    ["distributes nothing when every goal is reached", 500, [goal("a", 100, true)], {}],
    ["distributes nothing without a rollover", 0, [goal("a", 100)], {}],
  ])("%s", (_name, rolloverCents, goals, expected) => {
    expect(amounts(rolloverCents, goals)).toEqual(expected);
  });

  it("always hands out exactly the rollover", () => {
    // Deterministic pseudo-random numbers, so a failure can be reproduced.
    let state = 42;
    const random = (max: number) => {
      state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
      return state % max;
    };
    for (let run = 0; run < 1000; run++) {
      const goals = Array.from({ length: 1 + random(8) }, (_, index) =>
        goal(String(index), random(101), index > 0 && random(4) === 0),
      );
      const rolloverCents = random(50_000_000);
      const parts = distribute(rolloverCents, goals);
      expect(parts.reduce((sum, part) => sum + part.amountCents, 0)).toBe(rolloverCents);
      expect(parts.every((part) => part.amountCents > 0)).toBe(true);
    }
  });
});
