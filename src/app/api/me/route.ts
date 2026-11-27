import { z } from "zod";
import { toResponse } from "@/server/error-response";
import { parseBody } from "@/lib/validation";
import { auth } from "@/server/auth/auth";
import { requireUser } from "@/server/auth/require-user";
import { authed } from "@/server/auth/route";
import { limitAction } from "@/server/rate-limits";
import { withRequestLog } from "@/server/request-log";
import { deleteAccount } from "@/server/services/account";
import { getProfile, updateProfile } from "@/server/services/profile";

/** Text that counts as missing when it is empty. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => value || null)
    .optional();

const profileSchema = z
  .strictObject({
    firstName: optionalText(60),
    lastName: optionalText(60),
    accountNotes: optionalText(2000),
  })
  .refine((input) => Object.keys(input).length > 0);

const deleteSchema = z.object({
  confirm: z.literal("LÖSCHEN"),
  password: z.string().min(1).max(128),
});

export function GET(request: Request) {
  return withRequestLog(request, async () => {
    try {
      const user = await requireUser(request);
      return Response.json(await getProfile(user.id));
    } catch (error) {
      return toResponse(error);
    }
  });
}

export const PATCH = authed(async ({ request, user }) => {
  const input = await parseBody(request, profileSchema);
  return Response.json(await updateProfile(user.id, input));
});

export const DELETE = authed(async ({ request, user }) => {
  const { password } = await parseBody(request, deleteSchema);
  await limitAction(request, "delete-account", user.id);
  await deleteAccount(user.id, password);

  // The session went with the account; this only clears the cookies in the browser.
  const signedOut = await auth.api.signOut({ headers: request.headers, asResponse: true });
  const headers = new Headers();
  for (const cookie of signedOut.headers.getSetCookie()) headers.append("set-cookie", cookie);
  return new Response(null, { status: 204, headers });
});
