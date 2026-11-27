import { recommendationDismissSchema } from "@/lib/api/forecast";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { dismissRecommendation } from "@/server/services/recommendations";

export const POST = authed(async ({ request, user }) => {
  const { categoryId } = await parseBody(request, recommendationDismissSchema);
  return Response.json(await dismissRecommendation(user.id, categoryId));
});
