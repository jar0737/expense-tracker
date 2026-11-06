import { randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { AppError } from "@/lib/errors";
import { prisma } from "@/server/db";
import {
  ALLOWED_RECEIPT_TYPES,
  MAX_RECEIPT_BYTES,
  sanitizeFileName,
  STRIPPABLE_IMAGE_TYPES,
} from "@/server/domain/receipts";
import { deleteObject, putObject, signedGetUrl } from "@/server/storage/s3";
import { noopExtractor, type ReceiptExtractor } from "./receipt-extractor";

const SIGNED_URL_SECONDS = 5 * 60;

export function tooLargeError() {
  return new AppError("FILE_TOO_LARGE", 413, "Die Datei ist größer als 10 MB.");
}

function notFound() {
  return new AppError("NOT_FOUND", 404, "Beleg nicht gefunden.");
}

function toDto(receipt: {
  id: string;
  transactionId: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: Date;
}) {
  return {
    id: receipt.id,
    transactionId: receipt.transactionId,
    fileName: receipt.fileName,
    mimeType: receipt.mimeType,
    sizeBytes: receipt.sizeBytes,
    uploadedAt: receipt.uploadedAt.toISOString(),
  };
}

/** Sharp drops all metadata unless told otherwise. The rotation is applied first, not lost. */
async function stripMetadata(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes).rotate().toBuffer();
}

async function assertTransactionFree(userId: string, transactionId: string, receiptId?: string) {
  const transaction = await prisma.transaction.findFirst({
    where: { id: transactionId, userId },
    select: { receipt: { select: { id: true } } },
  });
  if (!transaction) throw new AppError("NOT_FOUND", 404, "Buchung nicht gefunden.");
  if (transaction.receipt && transaction.receipt.id !== receiptId) {
    throw new AppError("CONFLICT", 409, "Diese Buchung hat schon einen Beleg.");
  }
}

export async function uploadReceipt(
  userId: string,
  input: { bytes: Uint8Array; fileName: string; transactionId?: string },
  extractor: ReceiptExtractor = noopExtractor,
) {
  if (input.bytes.byteLength > MAX_RECEIPT_BYTES) throw tooLargeError();

  const detected = await fileTypeFromBuffer(input.bytes);
  if (!detected || !ALLOWED_RECEIPT_TYPES.has(detected.mime)) {
    throw new AppError(
      "UNSUPPORTED_FILE_TYPE",
      400,
      "Dieser Dateityp geht nicht. Erlaubt sind JPG, PNG, WebP, HEIC und PDF.",
    );
  }
  if (input.transactionId) await assertTransactionFree(userId, input.transactionId);

  const bytes = STRIPPABLE_IMAGE_TYPES.has(detected.mime)
    ? await stripMetadata(input.bytes).catch(() => {
        throw new AppError("INVALID_FILE", 400, "Die Datei lässt sich nicht lesen.");
      })
    : input.bytes;

  const id = randomUUID();
  const storageKey = `users/${userId}/receipts/${id}`;
  await putObject(storageKey, bytes, detected.mime);

  try {
    const extracted = await extractor.extract({ bytes, mimeType: detected.mime });
    const receipt = await prisma.receipt.create({
      data: {
        id,
        userId,
        storageKey,
        transactionId: input.transactionId,
        fileName: sanitizeFileName(input.fileName),
        mimeType: detected.mime,
        sizeBytes: bytes.byteLength,
        ...(extracted ? { extracted } : {}),
      },
    });
    return toDto(receipt);
  } catch (error) {
    // No file without a record: the upload stays repeatable.
    await deleteObject(storageKey);
    throw error;
  }
}

export async function getReceiptUrl(userId: string, receiptId: string) {
  const receipt = await prisma.receipt.findFirst({ where: { id: receiptId, userId } });
  if (!receipt) throw notFound();
  return {
    url: await signedGetUrl(receipt.storageKey, SIGNED_URL_SECONDS),
    expiresInSeconds: SIGNED_URL_SECONDS,
  };
}

/** Links a receipt to a booking, or removes the link with null. */
export async function linkReceipt(userId: string, receiptId: string, transactionId: string | null) {
  const receipt = await prisma.receipt.findFirst({ where: { id: receiptId, userId } });
  if (!receipt) throw notFound();
  if (transactionId) await assertTransactionFree(userId, transactionId, receiptId);

  const updated = await prisma.receipt
    .update({ where: { id: receiptId }, data: { transactionId } })
    .catch((error: unknown) => {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new AppError("CONFLICT", 409, "Diese Buchung hat schon einen Beleg.");
      }
      throw error;
    });
  return toDto(updated);
}

/** The file goes first: if that fails, the record remains and deleting can be retried. */
export async function deleteReceipt(userId: string, receiptId: string) {
  const receipt = await prisma.receipt.findFirst({ where: { id: receiptId, userId } });
  if (!receipt) throw notFound();
  await deleteObject(receipt.storageKey);
  await prisma.receipt.delete({ where: { id: receiptId } });
}
