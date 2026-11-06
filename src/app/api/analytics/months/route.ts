import { z } from "zod";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getMonthSeries } from "@/server/services/analytics";

const querySchema = z.object({
  count: z.coerce.number().int().min(1).max(24).default(6),
});

export const GET = authed(async ({ request, user }) => {
  const { count } = parseQuery(request, querySchema);
  return Response.json(await getMonthSeries(user.id, count));
});
