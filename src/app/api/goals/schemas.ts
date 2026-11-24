import { z } from "zod";
import { isAtMostFiftyYearsAhead } from "@/lib/dates";
import { amountCentsSchema } from "@/lib/validation";

export const goalNameSchema = z.string().trim().min(1).max(60);
export const targetCentsSchema = amountCentsSchema;
export const targetDateSchema = z.iso
  .date()
  .refine((day) => isAtMostFiftyYearsAhead(day, new Date()), {
    message: "Das Zieldatum liegt zu weit in der Zukunft.",
  });
