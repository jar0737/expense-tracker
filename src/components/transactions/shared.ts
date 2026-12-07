import type { QueryClient } from "@tanstack/react-query";
import { addMonths, germanMonth } from "@/lib/dates";

/** After a booking changes, everything that shows bookings or sums loads again. */
export function invalidateBookings(client: QueryClient) {
  for (const key of ["transactions", "summary", "dashboard", "budgets", "alerts", "analytics"]) {
    void client.invalidateQueries({ queryKey: [key] });
  }
}

/** The running month and the eleven before it, newest first, for month filters. */
export function recentMonths(current: string, count = 12) {
  return Array.from({ length: count }, (_, index) => {
    const month = addMonths(current, -index);
    return { value: month, label: germanMonth(month) };
  });
}

export const FREQUENCIES = [
  { value: "", label: "Einmalig" },
  { value: "WEEKLY", label: "Wöchentlich" },
  { value: "MONTHLY", label: "Monatlich" },
  { value: "QUARTERLY", label: "Quartalsweise" },
  { value: "YEARLY", label: "Jährlich" },
] as const;

export type Frequency = Exclude<(typeof FREQUENCIES)[number]["value"], "">;
