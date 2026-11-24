import { TZDate } from "@date-fns/tz";
import { addYears, format } from "date-fns";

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

/** How many months lie from one month to another; negative when the second is earlier. */
export function monthsBetween(from: string, to: string): number {
  const a = parseMonth(from);
  const b = parseMonth(to);
  return (b.year - a.year) * 12 + (b.monthNumber - a.monthNumber);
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

/** The "YYYY-MM-DD" day a moment belongs to in Berlin time. */
export function berlinDay(date: Date): string {
  return format(new TZDate(date.getTime(), TIME_ZONE), "yyyy-MM-dd");
}

/** Day of the month (1 to 31) in Berlin time. */
export function dayOfMonth(date: Date): number {
  return new TZDate(date.getTime(), TIME_ZONE).getDate();
}

/** Start (inclusive) and end (exclusive) of a Berlin day as UTC dates. */
export function dayRange(day: string): [start: Date, end: Date] {
  const start = atBerlinTime(day, 0);
  return [start, addBerlinDays(start, 1)];
}

/** Moves by calendar days and keeps the Berlin wall-clock time, also across a time change. */
export function addBerlinDays(date: Date, days: number): Date {
  const shifted = new TZDate(date.getTime(), TIME_ZONE);
  shifted.setDate(shifted.getDate() + days);
  return new Date(shifted.getTime());
}

/** Same day and Berlin wall-clock time in another month; a missing day becomes the month's last. */
export function sameDayInMonth(date: Date, month: string, day = dayOfMonth(date)): Date {
  const source = new TZDate(date.getTime(), TIME_ZONE);
  const clampedDay = Math.min(day, daysInMonth(month));
  return atBerlinTime(
    `${month}-${String(clampedDay).padStart(2, "0")}`,
    source.getHours(),
    source.getMinutes(),
  );
}

/** A plain date means 12:00 in Berlin, so the day cannot tip over at a time change. */
export function parseBookingDate(value: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? atBerlinTime(value) : new Date(value);
}

export function isAtMostOneYearAhead(date: Date, now: Date): boolean {
  return date.getTime() <= addYears(now, 1).getTime();
}

/** Whether a "YYYY-MM-DD" day lies at most 50 years ahead. */
export function isAtMostFiftyYearsAhead(day: string, now: Date): boolean {
  return day <= berlinDay(addYears(now, 50));
}

/** How many days of a month have started by now: all of a past month, none of a future one. */
export function elapsedDays(month: string, now: Date): number {
  const current = monthOf(now);
  if (month < current) return daysInMonth(month);
  return month === current ? dayOfMonth(now) : 0;
}

/** The end (exclusive) of the Berlin day a moment belongs to. */
export function endOfBerlinDay(date: Date): Date {
  return dayRange(berlinDay(date))[1];
}

/** The "YYYY-MM-DD" of a day in a month. */
export function dayInMonth(month: string, day: number): string {
  return `${month}-${String(day).padStart(2, "0")}`;
}

/** Weekday of a day in a month, with Monday as 0 and Sunday as 6. */
export function weekdayIndex(month: string, day: number): number {
  const { year, monthNumber } = parseMonth(month);
  return (new Date(Date.UTC(year, monthNumber - 1, day)).getUTCDay() + 6) % 7;
}

/** The `count` months up to and including `last`, oldest first. */
export function monthsUpTo(last: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addMonths(last, index - count + 1));
}

const MONTH_NAMES = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

/** "Oktober 2026" for "2026-10". */
export function germanMonth(month: string): string {
  const { year, monthNumber } = parseMonth(month);
  return `${MONTH_NAMES[monthNumber - 1]} ${year}`;
}

/** "12.10.2026" for "2026-10-12". */
export function germanDay(day: string): string {
  return day.split("-").toReversed().join(".");
}
