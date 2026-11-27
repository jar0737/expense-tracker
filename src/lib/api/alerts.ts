import { z } from "zod";
import { alert, page } from "./common";

export const alertListQuerySchema = z.object({
  open: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true")
    .meta({ description: "true: nur offene Warnungen" }),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const alertList = page(alert);
