import { z } from "zod";
import { idSchema } from "@/lib/validation";
import { id, timestamp } from "./common";

// --- Requests ------------------------------------------------------------------------------------

/** Documents the multipart form; the route reads it with FormData and a size limit. */
export const receiptUploadForm = z.object({
  file: z
    .string()
    .meta({
      format: "binary",
      description:
        "JPG, PNG, WebP, HEIC/HEIF oder PDF, höchstens 10 MB; JPG, PNG und WebP werden ohne Metadaten gespeichert",
    }),
  transactionId: id.optional().meta({ description: "Gleich mit einer Buchung verknüpfen" }),
});

export const receiptLinkSchema = z.object({
  transactionId: idSchema.nullable().meta({ description: "null löst die Verknüpfung" }),
});

// --- Responses -----------------------------------------------------------------------------------

export const receipt = z
  .strictObject({
    id,
    transactionId: id.nullable(),
    fileName: z.string(),
    mimeType: z.string(),
    sizeBytes: z.number().int(),
    uploadedAt: timestamp,
  })
  .meta({ id: "Receipt" });

export const receiptUrl = z.strictObject({
  url: z.url().meta({ description: "Signierte Adresse zum Abrufen der Datei" }),
  expiresInSeconds: z.number().int().meta({ example: 300 }),
});
