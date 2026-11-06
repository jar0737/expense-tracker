import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

export const TIME_ZONE = "Europe/Berlin";

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

function parseMonth(month: string): { year: number; monthNumber: number } {
  const match = MONTH_PATTERN.exec(month);
  if (!match) throw new RangeError(`Invalid month: ${month}`);
  return { year: Number(match[1]), monthNumber: Number(match[2]) };
}

function toMonth(year: number, monthNumber: number): string {
  return `${String(year).padStart(4, "0")}-${String(monthNumber).padStart(2, "0")}`;
}

/** The "YYYY-MM" month a moment belongs to in Berlin time. */
export function monthOf(date: Date): string {
  return format(new TZDate(date.getTime(), TIME_ZONE), "yyyy-MM");
}

/** Start (inclusive) and end (exclusive) of a Berlin month as UTC dates. */
export function monthRange(month: string): [start: Date, end: Date] {
  const { year, monthNumber } = parseMonth(month);
  const start = new TZDate(year, monthNumber - 1, 1, TIME_ZONE);
  const end = new TZDate(year, monthNumber, 1, TIME_ZONE);
  return [new Date(start.getTime()), new Date(end.getTime())];
}

/** The moment a "YYYY-MM-DD" day has the given wall-clock time in Berlin. */
export function atBerlinTime(day: string, hour = 12, minute = 0): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) throw new RangeError(`Invalid day: ${day}`);
  const date = new TZDate(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    hour,
    minute,
    TIME_ZONE,
  );
  return new Date(date.getTime());
}

export function addMonths(month: string, n: number): string {
  const { year, monthNumber } = parseMonth(month);
  const total = year * 12 + (monthNumber - 1) + n;
  return toMonth(Math.floor(total / 12), (((total % 12) + 12) % 12) + 1);
}

export function daysInMonth(month: string): number {
  const { year, monthNumber } = parseMonth(month);
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

/** A month is closed once it lies completely in the past, seen from Berlin. */
export function isClosedMonth(month: string, now: Date): boolean {
  parseMonth(month);
  return month < monthOf(now);
}
