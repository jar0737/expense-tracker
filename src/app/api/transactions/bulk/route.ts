import { transactionBulkSchema, transactionInputSchema } from "@/lib/api/transactions";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { limitAction } from "@/server/rate-limits";
import { bulkError, createTransactionsBulk } from "@/server/services/transactions";

export const POST = authed(async ({ request, user }) => {
  const { items } = await parseBody(request, transactionBulkSchema);

  const results = items.map((item) => transactionInputSchema.safeParse(item));
  const problems = results.flatMap((result, index) =>
    result.success
      ? []
      : result.error.issues.map((issue) => ({
          index,
          field: issue.path.join("."),
          message: issue.message,
        })),
  );
  if (problems.length > 0) throw bulkError(problems);

  const valid = results.flatMap((result) => (result.success ? [result.data] : []));
  await limitAction(request, "bulk", user.id);
  return Response.json(await createTransactionsBulk(user.id, valid), { status: 201 });
});
