import { authed } from "@/server/auth/route";
import { acknowledgeAlert } from "@/server/services/alerts";

export const POST = authed<{ id: string }>(async ({ user, params }) =>
  Response.json(await acknowledgeAlert(user.id, params.id)),
);
