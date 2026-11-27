/**
 * "Now" for everything that depends on today: months, due dates, forecasts, warnings.
 *
 * In development and tests APP_FIXED_TIME sets a fixed moment, so the end-to-end tests see
 * the seed month as on the mockup (12.10.2026). Production always uses the real time; env.ts
 * checks the format at start. Technical times (sessions, rate limits, the audit log) never use
 * this clock.
 */
export function currentTime(): Date {
  const fixed = process.env.APP_FIXED_TIME;
  if (fixed && process.env.NODE_ENV !== "production") {
    const date = new Date(fixed);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return new Date();
}
