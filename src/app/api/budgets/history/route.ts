import { budgetHistoryQuerySchema } from "@/lib/api/categories";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getBudgetHistory } from "@/server/services/budgets";

export const GET = authed(async ({ request, user }) => {
  const { months } = parseQuery(request, budgetHistoryQuerySchema);
  return Response.json(await getBudgetHistory(user.id, months));
});
