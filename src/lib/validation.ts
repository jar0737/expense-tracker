import { z } from "zod";
import { isAtMostOneYearAhead, parseBookingDate } from "./dates";
import { AppError } from "./errors";
import { currentTime } from "./clock";

// Default messages of all schemas in German, also in the details of validation errors.
z.config(z.locales.de());

export const PASSWORD_MIN_LENGTH = 12;

export const WEAK_PASSWORD_MESSAGE =
  "Das Passwort braucht mindestens 12 Zeichen, Groß- und Kleinbuchstaben und eine Zahl.";

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH)
  .regex(/\p{Lu}/u)
  .regex(/\p{Ll}/u)
  .regex(/\d/);

const MAX_INT_CENTS = 2_147_483_647;

export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const centsSchema = z.number().int().min(0).max(MAX_INT_CENTS);
export const idSchema = z.string().min(1).max(64);

/** Reads and validates a JSON body. A body that is no JSON counts as invalid input. */
export async function parseBody<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<z.output<S>> {
  const body: unknown = await request.json().catch(() => {
    throw new AppError("VALIDATION_ERROR", 400, "Die Eingabe ist ungültig.");
  });
  return schema.parse(body);
}

export function parseQuery<S extends z.ZodType>(request: Request, schema: S): z.output<S> {
  return schema.parse(Object.fromEntries(new URL(request.url).searchParams));
}

export const transactionTypeSchema = z.enum(["EXPENSE", "INCOME"]);
export const frequencySchema = z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]);
export const amountCentsSchema = z.number().int().positive().max(100_000_000);
export const descriptionSchema = z.string().trim().min(1).max(120);
export const noteSchema = z.string().max(1000).nullable();

/** A real calendar day or a full timestamp, at most one year ahead. */
export const bookingDateSchema = z
  .union([z.iso.date(), z.iso.datetime({ offset: true })])
  .refine((value) => isAtMostOneYearAhead(parseBookingDate(value), currentTime()), {
    message: "Das Datum darf höchstens 1 Jahr in der Zukunft liegen.",
  });

/** Like parseBody, for endpoints where the body may be left out entirely. */
export async function parseOptionalBody<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<z.output<S>> {
  const text = await request.text();
  if (text.trim() === "") return schema.parse({});
  return parseBody(new Request(request.url, { method: "POST", body: text }), schema);
}
