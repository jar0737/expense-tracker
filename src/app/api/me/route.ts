import { toResponse } from "@/lib/errors";
import { requireUser } from "@/server/auth/require-user";
import { getProfile } from "@/server/services/profile";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    return Response.json(await getProfile(user.id));
  } catch (error) {
    return toResponse(error);
  }
}
