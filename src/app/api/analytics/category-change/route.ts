import { monthQuerySchema } from "@/lib/api/transactions";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getCategoryChange } from "@/server/services/analytics";

export const GET = authed(async ({ request, user }) => {
  const { month } = parseQuery(request, monthQuerySchema);
  return Response.json(await getCategoryChange(user.id, month));
});
