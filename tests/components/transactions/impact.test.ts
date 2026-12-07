import { describe, expect, it } from "vitest";
import { impactOf } from "@/components/transactions/impact";

describe("impactOf", () => {
  it("adds the new amount to what was spent", () => {
    expect(impactOf(23200, 20000, 2450)).toEqual({
      spentCents: 23200,
      newCents: 2450,
      budgetCents: 20000,
      afterCents: 25650,
      pct: 128,
      overCents: 5650,
    });
  });

  it("stays under the budget without an overrun", () => {
    expect(impactOf(10000, 20000, 5000)).toMatchObject({ pct: 75, overCents: 0 });
  });

  it("has no share without a budget", () => {
    expect(impactOf(5000, 0, 1000)).toMatchObject({ pct: null, overCents: 0, afterCents: 6000 });
  });

  it("ignores a negative amount", () => {
    expect(impactOf(5000, 10000, -300)).toMatchObject({ newCents: 0, afterCents: 5000 });
  });
});
