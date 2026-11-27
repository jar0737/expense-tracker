import { describe, expect, it } from "vitest";
import {
  bulletLayout,
  burnGeometry,
  columnLayout,
  fanGeometry,
  heatLevel,
  niceMax,
  ringArcs,
  sparkPaths,
} from "@/components/charts/geometry";

// October 2026 of the seed data, as on the overview mockup.
const DAILY = [108898, 4960, 6730, 5815, 1399, 4785, 5170, 2450, 10150, 7140, 12920, 6430];
const CUMULATIVE = DAILY.map((_, index) => DAILY.slice(0, index + 1).reduce((a, b) => a + b, 0));
const OCTOBER = {
  daysInMonth: 31,
  cumulative: CUMULATIVE,
  budgetCents: 210000,
  planStartCents: 108898,
  projectedEndCents: 223587,
};
const SIZE = { width: 1000, height: 260 };

describe("burnGeometry", () => {
  const burn = burnGeometry(OCTOBER, SIZE);

  it("ends the spending line today at the October total", () => {
    expect(CUMULATIVE.at(-1)).toBe(176847);
    expect(burn.today).toBe(12);
    expect(burn.todayPoint).toEqual({ x: burn.x(12), y: burn.y(176847) });
    expect(burn.line.startsWith(`M0,${burn.y(108898)}`)).toBe(true);
  });

  it("spans day 1 to the last day of the month", () => {
    expect(burn.x(1)).toBe(0);
    expect(burn.x(31)).toBe(1000);
  });

  it("projects from today to the projected end", () => {
    expect(burn.projection).toBe(`M${burn.x(12)} ${burn.y(176847)} L1000 ${burn.y(223587)}`);
    expect(burn.endPoint).toEqual({ x: 1000, y: burn.y(223587) });
    expect(burn.valueOn(31)).toEqual({ cents: 223587, actual: false });
    expect(burn.valueOn(5)).toEqual({ cents: CUMULATIVE[4], actual: true });
  });

  it("runs the plan from the fixed costs of day 1 to the budget", () => {
    expect(burn.planOn(1)).toBe(108898);
    expect(burn.planOn(31)).toBe(210000);
    expect(burn.plan).toBe(`M0 ${burn.y(108898)} L1000 ${burn.y(210000)}`);
  });

  it("leaves room above budget and projection", () => {
    expect(burn.max).toBeGreaterThanOrEqual(223587);
    expect(burn.budgetY).toBeGreaterThan(0);
    expect(burn.y(0)).toBe(260);
  });

  it("draws nothing but the plan for a month without spending", () => {
    const empty = burnGeometry({ ...OCTOBER, cumulative: [], projectedEndCents: 0 }, SIZE);
    expect(empty.line).toBe("");
    expect(empty.projection).toBeNull();
    expect(empty.todayPoint).toBeNull();
  });

  it("has no projection for a finished month", () => {
    const full = burnGeometry({ ...OCTOBER, cumulative: Array(31).fill(1000) }, SIZE);
    expect(full.projection).toBeNull();
    expect(full.endPoint).toBeNull();
  });
});

describe("niceMax", () => {
  it("rounds up to a nice number with room above", () => {
    expect(niceMax(223587)).toBe(250000);
    expect(niceMax(0)).toBeGreaterThan(0);
  });
});

describe("columnLayout", () => {
  const months = [190200, 226400, 185600].map((value, index) => ({ label: String(index), value }));

  it("puts the columns side by side on a shared floor", () => {
    const { columns, y } = columnLayout(months, { width: 300, height: 100 }, { budget: 210000 });
    expect(columns).toHaveLength(3);
    expect(columns[1]!.x).toBeGreaterThan(columns[0]!.x + columns[0]!.width);
    for (const column of columns) expect(column.y + column.height).toBeCloseTo(100, 0);
    expect(columns[1]!.y).toBe(y(226400));
  });

  it("marks columns over the budget", () => {
    const { columns, budgetY } = columnLayout(
      months,
      { width: 300, height: 100 },
      { budget: 210000 },
    );
    expect(columns.map((column) => column.over)).toEqual([false, true, false]);
    expect(budgetY).not.toBeNull();
  });

  it("draws a whisker for a range", () => {
    const { columns, y } = columnLayout(
      [{ label: "Nov", value: 186728, range: [177392, 196065] }],
      { width: 100, height: 100 },
    );
    expect(columns[0]!.whisker).toEqual({ y1: y(196065), y2: y(177392) });
  });
});

describe("bulletLayout", () => {
  it("shows Freizeit at 116 % with the part beyond the budget", () => {
    const bar = bulletLayout(23150, 20000, 80);
    expect(bar.pct).toBe(116);
    expect(bar.withinPct).toBeCloseTo(76.9, 1);
    expect(bar.beyondPct).toBeCloseTo(12.1, 1);
    expect(bar.budgetPct).toBeCloseTo(76.9, 1);
    expect(bar.thresholdPct).toBeCloseTo(61.5, 1);
  });

  it("stops at the end of the scale", () => {
    expect(bulletLayout(50000, 20000, 80).clipped).toBe(true);
    expect(bulletLayout(50000, 20000, 80).beyondPct).toBeCloseTo(23.1, 1);
  });

  it("handles a category without budget", () => {
    expect(bulletLayout(0, 0, 80).pct).toBe(0);
    expect(bulletLayout(500, 0, 80).withinPct).toBeCloseTo(76.9, 1);
  });
});

describe("ringArcs", () => {
  it("draws one arc per category with spending, in their order", () => {
    const arcs = ringArcs(
      [
        { label: "Wohnen", value: 95000, color: "#3987E5" },
        { label: "Leer", value: 0, color: "#000" },
        { label: "Freizeit", value: 23150, color: "#C98500" },
      ],
      60,
      42,
    );
    expect(arcs.map((slice) => slice.label)).toEqual(["Wohnen", "Freizeit"]);
    expect(arcs[0]!.share).toBeCloseTo(95000 / 118150, 5);
    for (const slice of arcs) expect(slice.path).toMatch(/^M/);
  });
});

describe("sparkPaths", () => {
  it("spans the width and keeps inside the height", () => {
    const { line, area } = sparkPaths([3250, 3670, 3480], { width: 200, height: 36 });
    expect(line.startsWith("M0 ")).toBe(true);
    expect(line).toContain("200 ");
    expect(area.endsWith("Z")).toBe(true);
    expect(sparkPaths([], { width: 10, height: 10 }).line).toBe("");
  });
});

describe("fanGeometry", () => {
  it("finds the first month that reaches the target", () => {
    const months = [400000, 450000, 520000].map((expected, index) => ({
      label: String(index),
      expected,
      low: expected - 10000,
      high: expected + 10000,
    }));
    const fan = fanGeometry(months, { width: 200, height: 100 }, 500000);
    expect(fan.reachIndex).toBe(2);
    expect(fan.targetY).toBe(fan.y(500000));
    expect(fan.band).toMatch(/Z$/);
  });
});

describe("heatLevel", () => {
  it("has five steps and nothing for empty days", () => {
    expect(heatLevel(null, 100)).toBe(0);
    expect(heatLevel(0, 100)).toBe(0);
    expect(heatLevel(1, 100)).toBe(1);
    expect(heatLevel(100, 100)).toBe(5);
  });
});
