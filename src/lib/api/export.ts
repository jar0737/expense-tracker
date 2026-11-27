import { z } from "zod";

export const exportSchema = z.object({
  format: z.enum(["pdf", "csv"]),
  include: z
    .strictObject({
      forecastMonths: z
        .literal([3, 6, 12])
        .nullable()
        .default(null)
        .meta({ description: "Prognose über so viele Monate; null ohne Prognose" }),
      budgets: z.boolean().default(false),
      transactions: z
        .boolean()
        .default(false)
        .meta({ description: "Einzelbuchungen der 12 abgeschlossenen Monate" }),
      goals: z.boolean().default(false),
    })
    .prefault({})
    .meta({ description: "Nicht genannte Teile sind abgewählt" }),
});
