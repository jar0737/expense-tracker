import { monthQuerySchema } from "@/lib/api/transactions";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getTransactionSummary } from "@/server/services/transactions";

export const GET = authed(async ({ request, user }) => {
  const { month } = parseQuery(request, monthQuerySchema);
  return Response.json(await getTransactionSummary(user.id, month));
});
