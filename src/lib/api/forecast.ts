import { z } from "zod";
import { centsSchema, idSchema } from "@/lib/validation";
import { goalStatus } from "./goals";
import { cents, color, day, id, month } from "./common";

// --- Requests ------------------------------------------------------------------------------------

export const forecastQuerySchema = z.object({ months: z.enum(["3", "6", "12"]).default("12") });

export const recommendationApplySchema = z.object({
  items: z
    .array(z.object({ categoryId: idSchema, amountCents: centsSchema }))
    .min(1)
    .max(100)
    .refine((items) => new Set(items.map((item) => item.categoryId)).size === items.length, {
      message: "Jede Kategorie darf nur einmal vorkommen.",
    }),
});

export const recommendationDismissSchema = z.object({ categoryId: idSchema });

// --- Responses -----------------------------------------------------------------------------------

const range = { expectedCents: cents, lowCents: cents, highCents: cents };

export const forecast = z
  .strictObject({
    basedOnMonths: z
      .number()
      .int()
      .meta({ description: "Abgeschlossene Monate mit Buchungen, höchstens 6" }),
    months: z.array(
      z.strictObject({
        month,
        ...range,
        budgetCents: cents,
        over: z.boolean(),
        rolloverCents: cents,
      }),
    ),
    summary: z.strictObject({
      expectedTotalCents: cents,
      averageExpectedCents: cents,
      overMonths: z.array(month),
      savingsTodayCents: cents,
      savingsEndCents: cents.nullable(),
    }),
    categories: z.array(
      z.strictObject({
        id,
        name: z.string(),
        color,
        budgetCents: cents,
        ...range,
        differenceCents: cents.meta({ description: "Budget minus erwartete Ausgaben" }),
      }),
    ),
    goals: z.array(
      z.strictObject({
        id,
        name: z.string(),
        targetCents: cents,
        targetDate: day,
        currentCents: cents,
        months: z.array(z.strictObject({ month, ...range })),
        projectedAtTargetDateCents: cents.nullable(),
        projectedReachMonth: month.nullable(),
        status: goalStatus,
      }),
    ),
    disclaimer: z.string(),
  })
  .meta({ id: "Forecast" });

export const recommendations = z
  .strictObject({
    items: z.array(
      z.strictObject({
        categoryId: id,
        name: z.string(),
        kind: z.enum(["RAISE", "LOWER"]),
        currentCents: cents,
        proposedCents: cents,
        deltaCents: cents,
        reason: z.string(),
      }),
    ),
    balance: z.strictObject({
      raiseCents: cents,
      lowerCents: cents,
      missingCents: cents,
      freedCents: cents,
      netCents: cents,
      moves: z.array(z.strictObject({ fromCategoryId: id, toCategoryId: id, amountCents: cents })),
      items: z
        .array(z.strictObject({ categoryId: id, amountCents: cents }))
        .meta({ description: "Fertige Werte für POST /api/recommendations/apply" }),
    }),
    reason: z
      .string()
      .nullable()
      .meta({ description: "Warum es keine Empfehlungen gibt, etwa zu wenig Historie" }),
  })
  .meta({ id: "Recommendations" });

export const recommendationDismissed = z.strictObject({
  categoryId: id,
  until: month.meta({ description: "Ab diesem Monat wird wieder vorgeschlagen" }),
});
