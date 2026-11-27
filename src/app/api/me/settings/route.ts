import { settingsUpdateSchema } from "@/lib/api/account";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { updateSettings } from "@/server/services/profile";

export const PATCH = authed(async ({ request, user }) => {
  const input = await parseBody(request, settingsUpdateSchema);
  return Response.json(await updateSettings(user.id, input));
});
