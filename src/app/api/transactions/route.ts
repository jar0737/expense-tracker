import { transactionInputSchema, transactionListQuerySchema } from "@/lib/api/transactions";
import { parseBody, parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { createTransaction, listTransactions } from "@/server/services/transactions";

export const GET = authed(async ({ request, user }) => {
  return Response.json(
    await listTransactions(user.id, parseQuery(request, transactionListQuerySchema)),
  );
});

export const POST = authed(async ({ request, user }) => {
  const input = await parseBody(request, transactionInputSchema);
  return Response.json(await createTransaction(user.id, input), { status: 201 });
});
