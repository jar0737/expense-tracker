import { describe, expect, it } from "vitest";
import {
  addBerlinDays,
  addMonths,
  atBerlinTime,
  berlinDay,
  dayOfMonth,
  monthOf,
  monthRange,
  sameDayInMonth,
} from "@/lib/dates";
import { nextOccurrenceAfter, occurrences, type RecurrenceRule } from "@/server/domain/recurrence";

const days = (dates: Date[]) => dates.map(berlinDay);
const from = (day: string) => atBerlinTime(day, 0);

describe("occurrences", () => {
  it("falls back to the last day and returns to the original day", () => {
    const rule = { frequency: "MONTHLY" as const, startDate: atBerlinTime("2026-01-31") };
    expect(days(occurrences(rule, from("2026-01-01"), atBerlinTime("2026-05-31", 23)))).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
    ]);
  });

  it("uses 29 February in a leap year", () => {
    const rule = { frequency: "MONTHLY" as const, startDate: atBerlinTime("2028-01-31") };
    expect(days(occurrences(rule, from("2028-02-01"), atBerlinTime("2028-02-29", 23))).at(0)).toBe(
      "2028-02-29",
    );
  });

  it("keeps the weekday and the Berlin time across the time change", () => {
    const rule = { frequency: "WEEKLY" as const, startDate: atBerlinTime("2026-10-19") };
    const dates = occurrences(rule, from("2026-10-01"), from("2026-11-03"));
    expect(days(dates)).toEqual(["2026-10-19", "2026-10-26", "2026-11-02"]);
    expect(dates[0]?.toISOString()).toBe("2026-10-19T10:00:00.000Z");
    expect(dates[1]?.toISOString()).toBe("2026-10-26T11:00:00.000Z");
  });

  it("handles quarterly and yearly rules", () => {
    const quarterly = { frequency: "QUARTERLY" as const, startDate: atBerlinTime("2026-01-15") };
    expect(days(occurrences(quarterly, from("2026-01-01"), from("2026-08-01")))).toEqual([
      "2026-01-15",
      "2026-04-15",
      "2026-07-15",
    ]);
    const yearly = { frequency: "YEARLY" as const, startDate: atBerlinTime("2024-02-29") };
    expect(days(occurrences(yearly, from("2025-01-01"), from("2028-12-31")))).toEqual([
      "2025-02-28",
      "2026-02-28",
      "2027-02-28",
      "2028-02-29",
    ]);
  });

  it("respects endDate and pausedAt", () => {
    const base = { frequency: "MONTHLY" as const, startDate: atBerlinTime("2026-01-01") };
    const window = [from("2026-01-01"), from("2026-06-30")] as const;
    expect(occurrences({ ...base, endDate: atBerlinTime("2026-03-01") }, ...window)).toHaveLength(
      3,
    );
    expect(occurrences({ ...base, pausedAt: atBerlinTime("2026-02-15") }, ...window)).toHaveLength(
      2,
    );
  });

  it("returns nothing before the start", () => {
    const rule = { frequency: "MONTHLY" as const, startDate: atBerlinTime("2026-06-01") };
    expect(occurrences(rule, from("2026-01-01"), from("2026-05-31"))).toEqual([]);
  });
});

describe("nextOccurrenceAfter", () => {
  it("finds the next date", () => {
    const start = atBerlinTime("2026-01-31");
    const rule = { frequency: "MONTHLY" as const, startDate: start };
    expect(berlinDay(nextOccurrenceAfter(rule, start))).toBe("2026-02-28");
    expect(berlinDay(nextOccurrenceAfter(rule, atBerlinTime("2026-02-28")))).toBe("2026-03-31");
  });
});

describe("a start with seconds", () => {
  it("keeps the first date", () => {
    const startDate = new Date("2026-03-10T14:25:37.123Z");
    const rule = { frequency: "MONTHLY" as const, startDate };
    const dates = occurrences(rule, startDate, atBerlinTime("2026-04-30"));
    expect(dates[0]).toEqual(startDate);
    expect(days(dates)).toEqual(["2026-03-10", "2026-04-10"]);
  });

  it("does not repeat the start as the next date", () => {
    const startDate = new Date("2026-03-10T14:25:37.123Z");
    const next = nextOccurrenceAfter({ frequency: "MONTHLY", startDate }, startDate);
    expect(berlinDay(next)).toBe("2026-04-10");
  });
});

describe("long-running rules", () => {
  const MONTHS_PER_STEP = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 } as const;

  /** The plain definition: every date from the start, one after another. */
  function referenceDates(rule: RecurrenceRule, until: Date): Date[] {
    const dates: Date[] = [];
    for (let index = 0; ; index++) {
      const date =
        index === 0
          ? rule.startDate
          : rule.frequency === "WEEKLY"
            ? addBerlinDays(rule.startDate, index * 7)
            : sameDayInMonth(
                rule.startDate,
                addMonths(monthOf(rule.startDate), index * MONTHS_PER_STEP[rule.frequency]),
                dayOfMonth(rule.startDate),
              );
      if (date > until) return dates;
      dates.push(date);
    }
  }

  const FREQUENCIES = ["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"] as const;
  const STARTS = [
    atBerlinTime("2019-01-31", 23, 30),
    atBerlinTime("2020-02-29", 0, 15),
    atBerlinTime("2021-03-28", 2, 30), // the night clocks go forward
    atBerlinTime("2022-10-30", 2, 30), // the night clocks go back
    atBerlinTime("2023-05-30"),
    atBerlinTime("2026-10-12"),
  ];
  const RANGES = [
    [from("2018-01-01"), from("2019-02-01")],
    [from("2024-02-29"), atBerlinTime("2024-03-31", 23, 59)],
    [atBerlinTime("2026-10-12", 12), atBerlinTime("2026-10-12", 12)],
    [from("2026-03-29"), from("2026-03-30")],
    [from("2026-11-01"), atBerlinTime("2027-10-31", 23, 59)],
  ] as const;

  it.each(FREQUENCIES)("%s: gives the same dates as counting from the start", (frequency) => {
    for (const startDate of STARTS) {
      for (const [rangeFrom, rangeTo] of RANGES) {
        for (const endDate of [null, atBerlinTime("2026-06-15")]) {
          const rule = { frequency, startDate, endDate };
          const last = endDate && endDate < rangeTo ? endDate : rangeTo;
          const expected = referenceDates(rule, last).filter((date) => date >= rangeFrom);
          expect(
            occurrences(rule, rangeFrom, rangeTo),
            `${frequency} ${berlinDay(startDate)}`,
          ).toEqual(expected);
          // A year past the later of start and range holds the next date of every frequency.
          const horizon = addBerlinDays(rangeFrom > startDate ? rangeFrom : startDate, 400);
          const next = referenceDates(rule, horizon).find((date) => date > rangeFrom);
          expect(nextOccurrenceAfter(rule, rangeFrom)).toEqual(next);
        }
      }
    }
  });

  it("does not walk through all past dates of an old rule", () => {
    const rule = { frequency: "WEEKLY" as const, startDate: atBerlinTime("1996-01-01") };
    const started = performance.now();
    for (let month = 0; month < 240; month++) {
      const [start, end] = monthRange(addMonths("2026-01", month));
      occurrences(rule, start, new Date(end.getTime() - 1));
    }
    // Counting from 1996 every time takes seconds; jumping to the range takes milliseconds.
    expect(performance.now() - started).toBeLessThan(500);
  });
});
