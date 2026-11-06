import { z } from "zod";
import { monthSchema, parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getTransactionSummary } from "@/server/services/transactions";

const querySchema = z.object({ month: monthSchema });

export const GET = authed(async ({ request, user }) => {
  const { month } = parseQuery(request, querySchema);
  return Response.json(await getTransactionSummary(user.id, month));
});
