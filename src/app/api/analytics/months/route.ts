import { monthCountQuerySchema } from "@/lib/api/analytics";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getMonthSeries } from "@/server/services/analytics";

export const GET = authed(async ({ request, user }) => {
  const { count } = parseQuery(request, monthCountQuerySchema);
  return Response.json(await getMonthSeries(user.id, count));
});
