import { authed } from "@/server/auth/route";
import { getRecommendations } from "@/server/services/recommendations";

export const GET = authed(async ({ user }) => Response.json(await getRecommendations(user.id)));
