import { z } from "zod";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getForecast } from "@/server/services/forecast";

const querySchema = z.object({ months: z.enum(["3", "6", "12"]).default("12") });

export const GET = authed(async ({ request, user }) => {
  const { months } = parseQuery(request, querySchema);
  return Response.json(await getForecast(user.id, Number(months)));
});
