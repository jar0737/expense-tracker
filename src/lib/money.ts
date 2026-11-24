import { AppError } from "./errors";

const GROUPED_COMMA = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/; // 1.234 or 1.234,56
const PLAIN_COMMA = /^\d+(,\d{1,2})?$/; // 1234 or 24,5
const PLAIN_DOT = /^\d+\.\d{1,2}$/; // 24.50

/** Formats cents as "1.234,56 €". The space before € is non-breaking, as in de-DE. */
export function formatEUR(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError("formatEUR expects an integer number of cents");
  }
  const abs = Math.abs(cents);
  const euros = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, ".");
  const rest = String(abs % 100).padStart(2, "0");
  return `${cents < 0 ? "-" : ""}${euros},${rest} €`;
}

/** Like formatEUR, without the cents of a whole amount: "50 €". */
export function formatShortEUR(cents: number): string {
  return formatEUR(cents).replace(",00", "");
}

/** Parses user input into cents without floating point. Negative amounts are rejected. */
export function parseEUR(input: string): number {
  const text = input.trim();
  let normalized: string;
  if (GROUPED_COMMA.test(text)) {
    normalized = text.replaceAll(".", "").replace(",", ".");
  } else if (PLAIN_COMMA.test(text)) {
    normalized = text.replace(",", ".");
  } else if (PLAIN_DOT.test(text)) {
    normalized = text;
  } else {
    throw new AppError("VALIDATION_ERROR", 400, "Bitte gib einen gültigen Betrag ein.");
  }

  const [euros = "0", rest = ""] = normalized.split(".");
  const cents = Number(euros) * 100 + Number(rest.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) {
    throw new AppError("VALIDATION_ERROR", 400, "Der Betrag ist zu groß.");
  }
  return cents;
}
