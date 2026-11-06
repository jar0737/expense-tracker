import { z } from "zod";
import { AppError } from "./errors";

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
