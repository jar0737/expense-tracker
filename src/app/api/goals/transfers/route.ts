import { monthsQuerySchema } from "@/lib/api/goals";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getTransfers } from "@/server/services/goals";

export const GET = authed(async ({ request, user }) => {
  const { months } = parseQuery(request, monthsQuerySchema);
  return Response.json(await getTransfers(user.id, months));
});
