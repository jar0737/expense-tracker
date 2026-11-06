import { z } from "zod";
import { centsSchema, idSchema, monthSchema, parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getBudgetMonth, setBudgets } from "@/server/services/budgets";

const putSchema = z.object({
  items: z
    .array(z.object({ categoryId: idSchema, amountCents: centsSchema }))
    .max(200)
    .refine((items) => new Set(items.map((item) => item.categoryId)).size === items.length),
});

export const GET = authed<{ month: string }>(async ({ user, params }) => {
  return Response.json(await getBudgetMonth(user.id, monthSchema.parse(params.month)));
});

export const PUT = authed<{ month: string }>(async ({ request, user, params }) => {
  const month = monthSchema.parse(params.month);
  const { items } = await parseBody(request, putSchema);
  return Response.json(await setBudgets(user.id, month, items));
});
