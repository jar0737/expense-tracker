import { z } from "zod";
import {
  amountCentsSchema,
  bookingDateSchema,
  descriptionSchema,
  frequencySchema,
  idSchema,
  parseBody,
  transactionTypeSchema,
} from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { createRecurringRule, listRecurringRules } from "@/server/services/recurring";

const createSchema = z.object({
  type: transactionTypeSchema,
  amountCents: amountCentsSchema,
  description: descriptionSchema,
  categoryId: idSchema,
  frequency: frequencySchema,
  startDate: bookingDateSchema,
  endDate: z.iso.date().nullable().optional(),
});

export const GET = authed(async ({ user }) => {
  return Response.json({ items: await listRecurringRules(user.id), nextCursor: null });
});

export const POST = authed(async ({ request, user }) => {
  const input = await parseBody(request, createSchema);
  return Response.json(await createRecurringRule(user.id, input), { status: 201 });
});
