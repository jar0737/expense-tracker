import { z } from "zod";
import { monthOf } from "@/lib/dates";
import { monthSchema, parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { getDashboard } from "@/server/services/dashboard";

const querySchema = z.object({ month: monthSchema.optional() });

export const GET = authed(async ({ request, user }) => {
  const { month } = parseQuery(request, querySchema);
  return Response.json(await getDashboard(user.id, month ?? monthOf(new Date())));
});
