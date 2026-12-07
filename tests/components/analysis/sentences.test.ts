import { describe, expect, it } from "vitest";
import { goalSentences, weekdaySentence } from "@/components/analysis/sentences";

const week = (values: number[]) =>
  ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((weekday, index) => ({
    weekday,
    averageCents: values[index]!,
  }));

describe("weekdaySentence", () => {
  it("names a weekend that costs much more", () => {
    expect(weekdaySentence(week([1000, 1000, 1000, 1000, 1000, 3500, 4300]))).toBe(
      "Am Wochenende gibst du fast viermal so viel aus wie unter der Woche, am meisten sonntags.",
    );
  });

  it("names a week that costs more", () => {
    expect(weekdaySentence(week([3000, 3000, 3000, 3000, 3000, 1500, 1500]))).toBe(
      "Unter der Woche gibst du etwa doppelt so viel aus wie am Wochenende, am meisten montags.",
    );
  });

  it("calls an even spread even", () => {
    expect(weekdaySentence(week([1000, 1100, 1000, 1000, 1200, 1000, 1100]))).toBe(
      "Deine Ausgaben verteilen sich recht gleichmäßig über die Woche, am meisten freitags.",
    );
  });

  it("handles a month without variable spending", () => {
    expect(weekdaySentence(week([0, 0, 0, 0, 0, 0, 0]))).toBe(
      "In diesem Monat gab es keine Ausgaben ohne Fixkosten.",
    );
  });
});

// Amounts use a non-breaking space before the euro sign.
const plain = (texts: { head: string; sub: string }) => ({
  head: texts.head.replace(/ /g, " "),
  sub: texts.sub.replace(/ /g, " "),
});

describe("goalSentences", () => {
  const goal = {
    name: "Notgroschen",
    targetCents: 500000,
    targetDate: "2027-06-30",
    projectedAtTargetDateCents: 444200,
    projectedReachMonth: "2027-10",
    status: "TIGHT" as const,
  };

  it("names the reach month and how late it is", () => {
    expect(plain(goalSentences(goal))).toEqual({
      head: "Ziel erreicht im Oktober 2027.",
      sub: "Das ist 4 Monate nach deinem Zieldatum. Zum 30.06.2027 stehen voraussichtlich 4.442 € bereit, 89 % des Ziels.",
    });
  });

  it("names the end of the horizon when the goal is not reached in it", () => {
    expect(
      plain(
        goalSentences(
          { ...goal, projectedReachMonth: null },
          { month: "2027-04", expectedCents: 412040 },
        ),
      ),
    ).toEqual({
      head: "Ende April 2027 voraussichtlich 4.120 €.",
      sub: "Es fehlen dann noch 880 €. Zum 30.06.2027 stehen voraussichtlich 4.442 € bereit, 89 % des Ziels.",
    });
  });

  it("says when the goal is reached in time", () => {
    expect(
      plain(goalSentences({ ...goal, projectedReachMonth: "2027-05", status: "ON_TRACK" })),
    ).toEqual({
      head: "Ziel erreicht im Mai 2027.",
      sub: "Das ist rechtzeitig vor dem 30.06.2027.",
    });
  });
});
