import { describe, expect, it } from "vitest";
import {
  addBerlinDays,
  addMonths,
  atBerlinTime,
  berlinDay,
  dayOfMonth,
  dayInMonth,
  dayRange,
  daysInMonth,
  elapsedDays,
  endOfBerlinDay,
  germanDay,
  germanMonth,
  isAtMostFiftyYearsAhead,
  isAtMostOneYearAhead,
  isClosedMonth,
  monthOf,
  monthRange,
  monthsBetween,
  monthsUpTo,
  parseBookingDate,
  sameDayInMonth,
  weekdayIndex,
} from "@/lib/dates";

const HOUR = 3_600_000;

describe("atBerlinTime", () => {
  it("converts Berlin wall-clock time to UTC in summer and winter", () => {
    expect(atBerlinTime("2026-07-15", 12).toISOString()).toBe("2026-07-15T10:00:00.000Z");
    expect(atBerlinTime("2026-01-15", 12, 30).toISOString()).toBe("2026-01-15T11:30:00.000Z");
  });

  it("rejects malformed days", () => {
    expect(() => atBerlinTime("15.07.2026")).toThrow(RangeError);
  });
});

describe("monthOf", () => {
  it("assigns 01.11. 00:30 Berlin to November although UTC is still on 31.10.", () => {
    expect(monthOf(new Date("2026-10-31T23:30:00Z"))).toBe("2026-11");
  });

  it("uses the summer offset of two hours", () => {
    expect(monthOf(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07");
    expect(monthOf(new Date("2026-06-30T21:30:00Z"))).toBe("2026-06");
  });

  it("uses the winter offset of one hour", () => {
    expect(monthOf(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01");
    expect(monthOf(new Date("2026-12-31T22:59:59Z"))).toBe("2026-12");
  });
});

describe("monthRange", () => {
  it("returns Berlin month limits in UTC", () => {
    const [start, end] = monthRange("2026-07");
    expect(start.toISOString()).toBe("2026-06-30T22:00:00.000Z");
    expect(end.toISOString()).toBe("2026-07-31T22:00:00.000Z");
  });

  it("handles the switch to winter time in October (one hour longer)", () => {
    const [start, end] = monthRange("2026-10");
    expect(start.toISOString()).toBe("2026-09-30T22:00:00.000Z");
    expect(end.toISOString()).toBe("2026-10-31T23:00:00.000Z");
    expect(end.getTime() - start.getTime()).toBe((31 * 24 + 1) * HOUR);
  });

  it("handles the switch to summer time in March (one hour shorter)", () => {
    const [start, end] = monthRange("2026-03");
    expect(end.getTime() - start.getTime()).toBe((31 * 24 - 1) * HOUR);
  });

  it("crosses the year boundary", () => {
    expect(monthRange("2026-12")[1].toISOString()).toBe("2026-12-31T23:00:00.000Z");
  });

  it("is consistent with monthOf at both limits", () => {
    const [start, end] = monthRange("2026-11");
    expect(monthOf(start)).toBe("2026-11");
    expect(monthOf(new Date(end.getTime() - 1))).toBe("2026-11");
    expect(monthOf(end)).toBe("2026-12");
  });
});

describe("addMonths", () => {
  it.each([
    ["2026-10", 1, "2026-11"],
    ["2026-12", 1, "2027-01"],
    ["2026-01", -1, "2025-12"],
    ["2026-10", 0, "2026-10"],
    ["2026-10", 24, "2028-10"],
    ["2026-03", -15, "2024-12"],
    ["2026-12", -12, "2025-12"],
  ])("%s plus %i is %s", (month, n, expected) => {
    expect(addMonths(month, n)).toBe(expected);
  });
});

describe("daysInMonth", () => {
  it.each([
    ["2028-02", 29],
    ["2026-02", 28],
    ["2100-02", 28],
    ["2000-02", 29],
    ["2026-10", 31],
    ["2026-11", 30],
  ])("%s has %i days", (month, expected) => {
    expect(daysInMonth(month)).toBe(expected);
  });
});

describe("isClosedMonth", () => {
  const now = new Date("2026-10-12T10:00:00Z");

  it("treats past months as closed, the current and later ones as open", () => {
    expect(isClosedMonth("2026-09", now)).toBe(true);
    expect(isClosedMonth("2025-12", now)).toBe(true);
    expect(isClosedMonth("2026-10", now)).toBe(false);
    expect(isClosedMonth("2026-11", now)).toBe(false);
  });

  it("decides by Berlin time at the month boundary", () => {
    expect(isClosedMonth("2026-10", new Date("2026-10-31T22:59:59Z"))).toBe(false);
    expect(isClosedMonth("2026-10", new Date("2026-10-31T23:00:00Z"))).toBe(true);
  });
});

describe("invalid months", () => {
  it.each(["2026-13", "2026-00", "2026-1", "26-10", "abc", ""])("rejects %j", (month) => {
    expect(() => monthRange(month)).toThrow(RangeError);
    expect(() => addMonths(month, 1)).toThrow(RangeError);
    expect(() => daysInMonth(month)).toThrow(RangeError);
    expect(() => isClosedMonth(month, new Date())).toThrow(RangeError);
  });
});

describe("day helpers", () => {
  it("gives the Berlin day and day of month around midnight", () => {
    const shortlyAfterMidnight = new Date("2026-10-31T23:30:00Z");
    expect(berlinDay(shortlyAfterMidnight)).toBe("2026-11-01");
    expect(dayOfMonth(shortlyAfterMidnight)).toBe(1);
  });

  it("gives a day range of 25 hours on the day of the winter time change", () => {
    const [start, end] = dayRange("2026-10-25");
    expect(start.toISOString()).toBe("2026-10-24T22:00:00.000Z");
    expect(end.getTime() - start.getTime()).toBe(25 * HOUR);
  });

  it("keeps the wall-clock time when moving across a time change", () => {
    const moved = addBerlinDays(atBerlinTime("2026-03-28"), 1);
    expect(moved).toEqual(atBerlinTime("2026-03-29"));
    expect(moved.toISOString()).toBe("2026-03-29T10:00:00.000Z");
  });

  it("clamps to the last day of a shorter month", () => {
    const start = atBerlinTime("2026-01-31");
    expect(berlinDay(sameDayInMonth(start, "2026-02"))).toBe("2026-02-28");
    expect(berlinDay(sameDayInMonth(start, "2028-02"))).toBe("2028-02-29");
  });

  it("reads a plain date as 12:00 Berlin and keeps a full timestamp", () => {
    expect(parseBookingDate("2026-10-12").toISOString()).toBe("2026-10-12T10:00:00.000Z");
    expect(parseBookingDate("2026-10-12T18:30:00+02:00").toISOString()).toBe(
      "2026-10-12T16:30:00.000Z",
    );
  });

  it("limits dates to one year ahead", () => {
    const now = new Date("2026-10-12T10:00:00Z");
    expect(isAtMostOneYearAhead(new Date("2027-10-12T10:00:00Z"), now)).toBe(true);
    expect(isAtMostOneYearAhead(new Date("2027-10-12T10:00:01Z"), now)).toBe(false);
  });

  it("counts the elapsed days of past, current and future months", () => {
    const now = atBerlinTime("2026-10-12");
    expect(elapsedDays("2026-09", now)).toBe(30);
    expect(elapsedDays("2026-10", now)).toBe(12);
    expect(elapsedDays("2026-11", now)).toBe(0);
  });
});

describe("endOfBerlinDay", () => {
  it("gives the next Berlin midnight", () => {
    expect(endOfBerlinDay(atBerlinTime("2026-11-01", 3))).toEqual(atBerlinTime("2026-11-02", 0));
  });
});

describe("month lists and weekdays", () => {
  it("lists months up to the last one, oldest first", () => {
    expect(monthsUpTo("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });

  it("counts weekdays from Monday", () => {
    expect(weekdayIndex("2026-10", 12)).toBe(0);
    expect(weekdayIndex("2026-10", 18)).toBe(6);
  });

  it("builds a day string", () => {
    expect(dayInMonth("2026-10", 3)).toBe("2026-10-03");
  });
});

describe("isAtMostFiftyYearsAhead", () => {
  const now = atBerlinTime("2026-10-12");
  it.each([
    ["2026-10-13", true],
    ["2076-10-12", true],
    ["2076-10-13", false],
  ])("%s: %s", (day, expected) => {
    expect(isAtMostFiftyYearsAhead(day, now)).toBe(expected);
  });
});

describe("monthsBetween", () => {
  it.each([
    ["2026-10", "2026-10", 0],
    ["2026-11", "2027-02", 3],
    ["2027-02", "2026-11", -3],
  ])("from %s to %s are %i", (from, to, expected) => {
    expect(monthsBetween(from, to)).toBe(expected);
  });
});

describe("German dates", () => {
  it("writes months and days out", () => {
    expect(germanMonth("2026-03")).toBe("März 2026");
    expect(germanMonth("2026-12")).toBe("Dezember 2026");
    expect(germanDay("2026-10-02")).toBe("02.10.2026");
  });
});
