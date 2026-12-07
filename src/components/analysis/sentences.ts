import { germanDay, germanMonth } from "@/lib/dates";
import { formatShortEUR } from "@/lib/money";

const WEEKDAY_NAMES: Record<string, string> = {
  Mo: "montags",
  Di: "dienstags",
  Mi: "mittwochs",
  Do: "donnerstags",
  Fr: "freitags",
  Sa: "samstags",
  So: "sonntags",
};

function times(ratio: number): string {
  if (ratio >= 3.75) return `fast ${ratio >= 4.25 ? "fünfmal" : "viermal"} so viel`;
  if (ratio >= 2.75) return "etwa dreimal so viel";
  if (ratio >= 1.75) return "etwa doppelt so viel";
  return "etwas mehr";
}

/** One sentence on what stands out in the spending per weekday. */
export function weekdaySentence(weekdays: { weekday: string; averageCents: number }[]): string {
  if (weekdays.every((day) => day.averageCents === 0))
    return "In diesem Monat gab es keine Ausgaben ohne Fixkosten.";
  const average = (days: string[]) => {
    const picked = weekdays.filter((day) => days.includes(day.weekday));
    return picked.reduce((sum, day) => sum + day.averageCents, 0) / Math.max(1, picked.length);
  };
  const weekend = average(["Sa", "So"]);
  const week = average(["Mo", "Di", "Mi", "Do", "Fr"]);
  const top = weekdays.reduce((best, day) => (day.averageCents > best.averageCents ? day : best));
  const peak = `, am meisten ${WEEKDAY_NAMES[top.weekday] ?? top.weekday}`;
  if (week > 0 && weekend / week >= 1.4)
    return `Am Wochenende gibst du ${times(weekend / week)} aus wie unter der Woche${peak}.`;
  if (weekend > 0 && week / weekend >= 1.4)
    return `Unter der Woche gibst du ${times(week / weekend)} aus wie am Wochenende${peak}.`;
  return `Deine Ausgaben verteilen sich recht gleichmäßig über die Woche${peak}.`;
}

/** Whole euros, for sentences with „etwa“ and „rund“. */
const roughly = (cents: number) => formatShortEUR(Math.round(cents / 100) * 100);

export interface ForecastGoal {
  name: string;
  targetCents: number;
  targetDate: string;
  projectedAtTargetDateCents: number | null;
  projectedReachMonth: string | null;
  status: "ON_TRACK" | "TIGHT" | "LATE" | null;
}

/**
 * Headline and sub sentence of the fan chart, written from the data as in Prognose.dc.html.
 * `end` is the last month of the chosen horizon with its expected balance.
 */
export function goalSentences(
  goal: ForecastGoal,
  end?: { month: string; expectedCents: number },
): { head: string; sub: string } {
  const date = germanDay(goal.targetDate);
  const atDate =
    goal.projectedAtTargetDateCents === null
      ? null
      : `Zum ${date} stehen voraussichtlich ${roughly(goal.projectedAtTargetDateCents)} bereit, ${Math.min(100, Math.round((goal.projectedAtTargetDateCents / goal.targetCents) * 100))} % des Ziels.`;

  if (goal.projectedReachMonth === null) {
    if (!end)
      return {
        head: `${formatShortEUR(goal.targetCents)} sind noch nicht in Reichweite.`,
        sub: atDate ?? "",
      };
    const missing = Math.max(0, goal.targetCents - end.expectedCents);
    return {
      head: `Ende ${germanMonth(end.month)} voraussichtlich ${roughly(end.expectedCents)}.`,
      sub: `Es fehlen dann noch ${roughly(missing)}.${atDate ? ` ${atDate}` : ""}`,
    };
  }
  const reach = goal.projectedReachMonth;
  const late = reach > goal.targetDate.slice(0, 7);
  return {
    head: `Ziel erreicht im ${germanMonth(reach)}.`,
    sub: late
      ? `Das ist ${monthsLater(goal.targetDate.slice(0, 7), reach)} nach deinem Zieldatum.${atDate ? ` ${atDate}` : ""}`
      : `Das ist rechtzeitig vor dem ${date}.`,
  };
}

function monthsLater(from: string, to: string): string {
  const [fromYear, fromMonth] = from.split("-").map(Number) as [number, number];
  const [toYear, toMonth] = to.split("-").map(Number) as [number, number];
  const count = (toYear - fromYear) * 12 + (toMonth - fromMonth);
  return count === 1 ? "1 Monat" : `${count} Monate`;
}
