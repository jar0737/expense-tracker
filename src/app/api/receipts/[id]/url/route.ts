import { authed } from "@/server/auth/route";
import { getReceiptUrl } from "@/server/services/receipts";

export const GET = authed<{ id: string }>(async ({ user, params }) => {
  return Response.json(await getReceiptUrl(user.id, params.id));
});
