import { transactionUpdateSchema } from "@/lib/api/transactions";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { deleteTransaction, updateTransaction } from "@/server/services/transactions";

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseBody(request, transactionUpdateSchema);
  return Response.json(await updateTransaction(user.id, params.id, input));
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  return Response.json(await deleteTransaction(user.id, params.id));
});
