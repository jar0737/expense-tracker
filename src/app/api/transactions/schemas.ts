import { z } from "zod";
import {
  amountCentsSchema,
  bookingDateSchema,
  descriptionSchema,
  frequencySchema,
  idSchema,
  noteSchema,
  transactionTypeSchema,
} from "@/lib/validation";

export const transactionInputSchema = z.object({
  type: transactionTypeSchema,
  amountCents: amountCentsSchema,
  date: bookingDateSchema,
  description: descriptionSchema,
  categoryId: idSchema,
  note: noteSchema.optional(),
  recurring: z.object({ frequency: frequencySchema }).nullable().optional(),
});

export const MAX_BULK_ITEMS = 100;
