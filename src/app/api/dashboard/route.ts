import { dashboardQuerySchema } from "@/lib/api/analytics";
import { monthOf } from "@/lib/dates";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getDashboard } from "@/server/services/dashboard";
import { currentTime } from "@/lib/clock";

export const GET = authed(async ({ request, user }) => {
  const { month } = parseQuery(request, dashboardQuerySchema);
  return Response.json(await getDashboard(user.id, month ?? monthOf(currentTime())));
});
