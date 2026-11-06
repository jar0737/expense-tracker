import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 12;

export const WEAK_PASSWORD_MESSAGE =
  "Das Passwort braucht mindestens 12 Zeichen, Groß- und Kleinbuchstaben und eine Zahl.";

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH)
  .regex(/\p{Lu}/u)
  .regex(/\p{Ll}/u)
  .regex(/\d/);
