import { receiptLinkSchema } from "@/lib/api/receipts";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { deleteReceipt, linkReceipt } from "@/server/services/receipts";

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const { transactionId } = await parseBody(request, receiptLinkSchema);
  return Response.json(await linkReceipt(user.id, params.id, transactionId));
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await deleteReceipt(user.id, params.id);
  return new Response(null, { status: 204 });
});
