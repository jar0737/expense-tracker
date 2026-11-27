import { goalSharesSchema } from "@/lib/api/goals";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { setShares } from "@/server/services/goals";

export const PUT = authed(async ({ request, user }) => {
  const { shares } = await parseBody(request, goalSharesSchema);
  return Response.json(await setShares(user.id, shares));
});
