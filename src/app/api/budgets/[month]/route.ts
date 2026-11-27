import { budgetPutSchema } from "@/lib/api/categories";
import { monthSchema, parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getBudgetMonth, setBudgets } from "@/server/services/budgets";

export const GET = authed<{ month: string }>(async ({ user, params }) => {
  return Response.json(await getBudgetMonth(user.id, monthSchema.parse(params.month)));
});

export const PUT = authed<{ month: string }>(async ({ request, user, params }) => {
  const month = monthSchema.parse(params.month);
  const { items } = await parseBody(request, budgetPutSchema);
  return Response.json(await setBudgets(user.id, month, items));
});
