import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { formatEUR, formatShortEUR, parseEUR } from "@/lib/money";

describe("formatEUR", () => {
  it.each([
    [123456, "1.234,56 €"],
    [0, "0,00 €"],
    [5, "0,05 €"],
    [-123456, "-1.234,56 €"],
    [-5, "-0,05 €"],
    [100000000, "1.000.000,00 €"],
    [99999, "999,99 €"],
  ])("formats %i", (cents, expected) => {
    expect(formatEUR(cents)).toBe(expected);
  });

  it("matches the de-DE standard", () => {
    const standard = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
    expect(formatEUR(123456)).toBe(standard.format(1234.56));
  });

  it("rejects non-integer cents", () => {
    expect(() => formatEUR(1.5)).toThrow(RangeError);
  });
});

describe("parseEUR", () => {
  it.each([
    ["1.234,56", 123456],
    ["1.234", 123400],
    ["1.234.567,89", 123456789],
    ["24,5", 2450],
    ["24,50", 2450],
    ["24.50", 2450],
    ["24.5", 2450],
    ["1234", 123400],
    ["1234,56", 123456],
    ["0", 0],
    ["0,07", 7],
    ["  12,30 ", 1230],
    ["19,99", 1999],
    ["1.15", 115],
  ])("parses %j", (input, expected) => {
    expect(parseEUR(input)).toBe(expected);
  });

  it.each([
    "",
    "   ",
    "abc",
    "12a",
    "1,234.56",
    "1.23,45",
    "12.345.6",
    "1,2,3",
    "12,345",
    "12.345,678",
    ",50",
    "-5",
    "1e5",
    "99999999999999999999",
  ])("rejects %j", (input) => {
    expect(() => parseEUR(input)).toThrow(AppError);
  });
});

describe("formatShortEUR", () => {
  it.each([
    [5000, "50\u00a0€"],
    [23150, "231,50\u00a0€"],
    [100000000, "1.000.000\u00a0€"],
    [100, "1\u00a0€"],
  ])("%i is %s", (cents, expected) => {
    expect(formatShortEUR(cents)).toBe(expected);
  });
});
