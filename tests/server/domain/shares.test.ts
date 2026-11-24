import { describe, expect, it } from "vitest";
import { scaleShares, sharesWithNewGoal } from "@/server/domain/shares";

const total = (shares: number[]) => shares.reduce((sum, share) => sum + share, 0);

describe("scaleShares", () => {
  it.each<[string, number[], number, number[]]>([
    ["keeps shares that already fit", [70, 30], 100, [70, 30]],
    ["passes a removed share on proportionally", [40, 20], 100, [67, 33]],
    ["cuts proportionally", [70, 30], 67, [47, 20]],
    ["splits evenly when all shares are zero", [0, 0], 100, [50, 50]],
    ["splits an odd rest from the front", [0, 0, 0], 100, [34, 33, 33]],
    ["has nothing to scale without goals", [], 100, []],
  ])("%s", (_name, shares, target, expected) => {
    expect(scaleShares(shares, target)).toEqual(expected);
  });

  it("always adds up to the target", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const shares = Array.from({ length: 1 + (seed % 9) }, (_, i) => (seed * (i + 3) * 7) % 41);
      expect(total(scaleShares(shares, 100))).toBe(100);
    }
  });
});

describe("sharesWithNewGoal", () => {
  it.each<[string, number[], { existing: number[]; added: number }]>([
    ["gives the first goal everything", [], { existing: [], added: 100 }],
    ["halves for the second goal", [100], { existing: [50], added: 50 }],
    ["cuts the others proportionally for the third", [70, 30], { existing: [47, 20], added: 33 }],
  ])("%s", (_name, existing, expected) => {
    expect(sharesWithNewGoal(existing)).toEqual(expected);
  });
});
