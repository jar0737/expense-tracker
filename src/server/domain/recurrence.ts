import { addBerlinDays, addMonths, dayOfMonth, monthOf, sameDayInMonth } from "@/lib/dates";

export type RecurrenceFrequency = "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";

export type RecurrenceRule = {
  frequency: RecurrenceFrequency;
  startDate: Date;
  endDate?: Date | null;
  pausedAt?: Date | null;
};

const MONTHS_PER_STEP = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 } as const;

/**
 * The n-th date of a rule, always derived from the start: a rule on the 31. falls back to the
 * 30. in April and returns to the 31. in May.
 */
function occurrenceAt(rule: RecurrenceRule, index: number): Date {
  // The first date is the start itself, seconds included, so it can never fall before the start.
  if (index === 0) return rule.startDate;
  if (rule.frequency === "WEEKLY") return addBerlinDays(rule.startDate, index * 7);
  const month = addMonths(monthOf(rule.startDate), index * MONTHS_PER_STEP[rule.frequency]);
  return sameDayInMonth(rule.startDate, month, dayOfMonth(rule.startDate));
}

/** All dates of a rule in [from, to]. Ends at endDate, and a paused rule produces nothing new. */
export function occurrences(rule: RecurrenceRule, from: Date, to: Date): Date[] {
  const last = [to, rule.endDate, rule.pausedAt]
    .filter((limit): limit is Date => limit != null)
    .reduce((earliest, limit) => (limit < earliest ? limit : earliest));

  const result: Date[] = [];
  for (let index = 0; ; index++) {
    const date = occurrenceAt(rule, index);
    if (date > last) return result;
    if (date >= from) result.push(date);
  }
}

/** The first date of a rule after the given moment, ignoring end and pause. */
export function nextOccurrenceAfter(rule: RecurrenceRule, after: Date): Date {
  for (let index = 0; ; index++) {
    const date = occurrenceAt(rule, index);
    if (date > after) return date;
  }
}
