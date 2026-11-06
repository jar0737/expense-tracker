import { z } from "zod";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getBudgetHistory } from "@/server/services/budgets";

const querySchema = z.object({
  months: z.coerce.number().int().min(1).max(24).default(6),
});

export const GET = authed(async ({ request, user }) => {
  const { months } = parseQuery(request, querySchema);
  return Response.json(await getBudgetHistory(user.id, months));
});
