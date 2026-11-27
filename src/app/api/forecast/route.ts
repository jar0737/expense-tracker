import { forecastQuerySchema } from "@/lib/api/forecast";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getForecast } from "@/server/services/forecast";

export const GET = authed(async ({ request, user }) => {
  const { months } = parseQuery(request, forecastQuerySchema);
  return Response.json(await getForecast(user.id, Number(months)));
});
