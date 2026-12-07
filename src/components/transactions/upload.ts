import { ApiError, type Receipt } from "@/lib/api/client";

export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;
const TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
];

/** A German message when the file cannot be a receipt, otherwise null. */
export function receiptProblem(file: File): string | null {
  if (file.size > MAX_RECEIPT_BYTES)
    return "Die Datei ist größer als 10 MB. Bitte wähle eine kleinere.";
  const byName = /\.(jpe?g|png|webp|heic|heif|pdf)$/i.test(file.name);
  if (!TYPES.includes(file.type) && !byName)
    return "Bitte wähle ein Foto (JPG, PNG, WebP, HEIC) oder ein PDF.";
  return null;
}

/** Uploads with XMLHttpRequest, because fetch reports no upload progress. */
export function uploadReceipt(
  file: File,
  transactionId: string,
  onProgress: (pct: number) => void,
) {
  return new Promise<Receipt>((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    form.append("transactionId", transactionId);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/receipts");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      const payload = (() => {
        try {
          return JSON.parse(xhr.responseText) as unknown;
        } catch {
          return null;
        }
      })();
      if (xhr.status >= 200 && xhr.status < 300) return resolve(payload as Receipt);
      const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
      reject(
        new ApiError(
          xhr.status,
          error?.code ?? "ERROR",
          error?.message ?? "Der Beleg konnte nicht hochgeladen werden.",
        ),
      );
    };
    xhr.onerror = () =>
      reject(new ApiError(0, "NETWORK", "Keine Verbindung. Bitte versuche es noch einmal."));
    xhr.send(form);
  });
}
