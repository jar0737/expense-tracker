import { recommendationApplySchema } from "@/lib/api/forecast";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { applyRecommendations } from "@/server/services/recommendations";

export const POST = authed(async ({ request, user }) => {
  const { items } = await parseBody(request, recommendationApplySchema);
  return Response.json(await applyRecommendations(user.id, items));
});
