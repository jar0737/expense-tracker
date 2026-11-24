import { describe, expect, it } from "vitest";
import { findAnomalyWindows, type AnomalyExpense } from "@/server/domain/anomaly";

const SETTINGS = { count: 4, minCents: 5000, windowHours: 72 };
const START = Date.UTC(2026, 9, 9, 17);

/** An expense at the given hour after the start. */
function at(hour: number, amountCents = 6000, id = `h${hour}`): AnomalyExpense {
  return { id, amountCents, bookedAt: new Date(START + hour * 3_600_000) };
}

const ids = (expenses: AnomalyExpense[], settings = SETTINGS) =>
  findAnomalyWindows(expenses, settings).map((window) => window.transactionIds);

describe("findAnomalyWindows", () => {
  it.each<[string, AnomalyExpense[], string[][]]>([
    [
      "finds four within the window",
      [at(0), at(22), at(43), at(47)],
      [["h0", "h22", "h43", "h47"]],
    ],
    [
      "counts the exact end of the window",
      [at(0), at(1), at(2), at(72)],
      [["h0", "h1", "h2", "h72"]],
    ],
    ["does not count a moment later", [at(0), at(1), at(2), at(72.01)], []],
    ["needs the full count", [at(0), at(1), at(2)], []],
    ["ignores amounts at the limit", [at(0), at(1), at(2), at(3, 5000)], []],
    [
      "counts amounts a cent above the limit",
      [at(0, 5001), at(1, 5001), at(2, 5001), at(3, 5001)],
      [["h0", "h1", "h2", "h3"]],
    ],
    [
      "finds more than the count",
      [at(0), at(1), at(2), at(3), at(4)],
      [["h0", "h1", "h2", "h3", "h4"]],
    ],
    [
      "merges overlapping windows",
      [at(0), at(1), at(2), at(60), at(61), at(80), at(90)],
      [["h0", "h1", "h2", "h60", "h61", "h80", "h90"]],
    ],
    [
      "keeps separate windows apart",
      [at(0), at(1), at(2), at(3), at(500), at(501), at(502), at(503)],
      [
        ["h0", "h1", "h2", "h3"],
        ["h500", "h501", "h502", "h503"],
      ],
    ],
    ["sorts by time first", [at(47), at(0), at(43), at(22)], [["h0", "h22", "h43", "h47"]]],
    ["has nothing for no expenses", [], []],
  ])("%s", (_name, expenses, expected) => {
    expect(ids(expenses)).toEqual(expected);
  });

  it("reports start, end and total", () => {
    expect(findAnomalyWindows([at(0), at(1), at(2), at(3, 7000)], SETTINGS)).toEqual([
      {
        from: new Date(START),
        to: new Date(START + 3 * 3_600_000),
        transactionIds: ["h0", "h1", "h2", "h3"],
        totalCents: 25000,
      },
    ]);
  });

  it("uses the settings", () => {
    const expenses = [at(0, 1500), at(20, 1500)];
    expect(ids(expenses, { count: 2, minCents: 1000, windowHours: 24 })).toEqual([["h0", "h20"]]);
  });
});
