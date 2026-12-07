import { describe, expect, it } from "vitest";
import { parseShare, sharesProblem } from "@/components/goals/shares";

describe("sharesProblem", () => {
  it("accepts shares that add up to 100", () => {
    expect(sharesProblem([60, 40])).toBeNull();
    expect(sharesProblem([50, 30, 20])).toBeNull();
    expect(sharesProblem([100, 0, 0])).toBeNull();
  });

  it("names what is missing", () => {
    expect(sharesProblem([50, 30, 10])).toBe("Es fehlen noch 10 %.");
  });

  it("names what is too much", () => {
    expect(sharesProblem([60, 30, 20])).toBe("Das sind 10 % zu viel.");
  });

  it("rejects empty, broken and out-of-range values", () => {
    const message = "Bitte gib für jedes Ziel eine ganze Zahl zwischen 0 und 100 ein.";
    expect(sharesProblem([null, 100])).toBe(message);
    expect(sharesProblem([50.5, 49.5])).toBe(message);
    expect(sharesProblem([120, -20])).toBe(message);
  });
});

describe("parseShare", () => {
  it("reads whole numbers and nothing else", () => {
    expect(parseShare(" 40 ")).toBe(40);
    expect(parseShare("")).toBeNull();
    expect(parseShare("4,5")).toBeNull();
    expect(parseShare("abc")).toBeNull();
  });
});
