import { z } from "zod";
import { idSchema, parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { deleteReceipt, linkReceipt } from "@/server/services/receipts";

const linkSchema = z.object({ transactionId: idSchema.nullable() });

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const { transactionId } = await parseBody(request, linkSchema);
  return Response.json(await linkReceipt(user.id, params.id, transactionId));
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await deleteReceipt(user.id, params.id);
  return new Response(null, { status: 204 });
});
