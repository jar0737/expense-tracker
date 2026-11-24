import { AppError } from "@/lib/errors";
import { authed } from "@/server/auth/route";
import { MAX_RECEIPT_BYTES } from "@/server/domain/receipts";
import { limitAction } from "@/server/rate-limits";
import { tooLargeError, uploadReceipt } from "@/server/services/receipts";

// Room for the multipart boundaries and field headers around the file.
const MAX_BODY_BYTES = MAX_RECEIPT_BYTES + 64 * 1024;

/** Reads the body and stops at the limit, also when a client sends no or a wrong length. */
async function readLimitedBody(request: Request): Promise<BodyInit> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) throw tooLargeError();
  if (!request.body) return new Uint8Array();

  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      throw tooLargeError();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

async function readForm(request: Request): Promise<FormData> {
  const body = await readLimitedBody(request);
  const contentType = request.headers.get("content-type") ?? "";
  return new Response(body, { headers: { "content-type": contentType } }).formData().catch(() => {
    throw new AppError("VALIDATION_ERROR", 400, "Die Eingabe ist ungültig.");
  });
}

export const POST = authed(async ({ request, user }) => {
  await limitAction(request, "upload", user.id);
  const form = await readForm(request);

  const file = form.get("file");
  if (!(file instanceof File)) {
    throw new AppError("VALIDATION_ERROR", 400, "Bitte wähle eine Datei aus.");
  }
  if (file.size > MAX_RECEIPT_BYTES) throw tooLargeError();

  const transactionId = form.get("transactionId");
  const receipt = await uploadReceipt(user.id, {
    bytes: new Uint8Array(await file.arrayBuffer()),
    fileName: file.name,
    transactionId: typeof transactionId === "string" && transactionId ? transactionId : undefined,
  });
  return Response.json(receipt, { status: 201 });
});
