import { z } from "zod";
import { isAtMostFiftyYearsAhead } from "@/lib/dates";
import { amountCentsSchema, idSchema } from "@/lib/validation";
import { cents, day, id, month, page, pct } from "./common";
import { currentTime } from "@/lib/clock";

// --- Requests ------------------------------------------------------------------------------------

export const goalNameSchema = z.string().trim().min(1).max(60);
export const targetCentsSchema = amountCentsSchema;
export const targetDateSchema = z.iso
  .date()
  .refine((value) => isAtMostFiftyYearsAhead(value, currentTime()), {
    message: "Das Zieldatum liegt zu weit in der Zukunft.",
  })
  .meta({ description: "In der Zukunft, höchstens 50 Jahre voraus" });

export const goalCreateSchema = z.strictObject({
  name: goalNameSchema,
  targetCents: targetCentsSchema,
  targetDate: targetDateSchema,
  startCents: amountCentsSchema
    .or(z.literal(0))
    .optional()
    .meta({ description: "Was schon angespart ist" }),
});

export const goalUpdateSchema = z
  .strictObject({
    name: goalNameSchema.optional(),
    targetCents: targetCentsSchema.optional(),
    targetDate: targetDateSchema.optional(),
  })
  .refine((input) => Object.keys(input).length > 0);

export const goalSharesSchema = z.object({
  shares: z
    .array(z.object({ goalId: idSchema, sharePct: z.number().int().min(0).max(100) }))
    .min(1)
    .max(20)
    .meta({ description: "Jedes aktive Ziel genau einmal; zusammen 100" }),
});

export const monthsQuerySchema = z.object({
  months: z.coerce.number().int().min(1).max(24).default(6),
});

// --- Responses -----------------------------------------------------------------------------------

export const goalStatus = z
  .enum(["ON_TRACK", "TIGHT", "LATE"])
  .nullable()
  .meta({ description: "Prognose zum Zieldatum; null ohne abgeschlossenen Monat" });

export const goal = z
  .strictObject({
    id,
    name: z.string(),
    targetCents: cents,
    targetDate: day,
    sharePct: pct,
    currentCents: cents,
    pct,
    projectedAtTargetDateCents: cents.nullable(),
    projectedReachMonth: month
      .nullable()
      .meta({ description: "null, wenn nicht in den nächsten 12 Monaten" }),
    status: goalStatus,
  })
  .meta({ id: "Goal" });

export const goalList = page(goal).extend({
  totalCents: cents.meta({ description: "Stand aller aktiven Ziele" }),
});

export const goalTransfers = z.strictObject({
  months: z.array(
    z.strictObject({
      month,
      rolloverCents: cents,
      reason: z
        .enum(["OVER_BUDGET", "NOTHING_LEFT", "NO_BOOKINGS", "NO_OPEN_GOAL"])
        .nullable()
        .meta({ description: "Warum der Monat nichts verteilt hat; null, wenn er verteilt hat" }),
      goals: z.array(z.strictObject({ goalId: id, name: z.string(), amountCents: cents })),
    }),
  ),
});
