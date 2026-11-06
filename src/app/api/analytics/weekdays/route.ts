import { z } from "zod";
import { monthSchema, parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getWeekdayAverages } from "@/server/services/analytics";

const querySchema = z.object({ month: monthSchema });

export const GET = authed(async ({ request, user }) => {
  const { month } = parseQuery(request, querySchema);
  return Response.json(await getWeekdayAverages(user.id, month));
});
