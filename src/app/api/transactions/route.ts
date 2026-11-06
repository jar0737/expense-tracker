import { z } from "zod";
import {
  idSchema,
  monthSchema,
  parseBody,
  parseQuery,
  transactionTypeSchema,
} from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { createTransaction, listTransactions } from "@/server/services/transactions";
import { transactionInputSchema } from "./schemas";

const listSchema = z.object({
  month: monthSchema.optional(),
  categoryId: idSchema.optional(),
  type: transactionTypeSchema.optional(),
  recurring: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  q: z.string().max(120).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const GET = authed(async ({ request, user }) => {
  return Response.json(await listTransactions(user.id, parseQuery(request, listSchema)));
});

export const POST = authed(async ({ request, user }) => {
  const input = await parseBody(request, transactionInputSchema);
  return Response.json(await createTransaction(user.id, input), { status: 201 });
});
