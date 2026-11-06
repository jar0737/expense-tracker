export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;

export const ALLOWED_RECEIPT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
]);

/** Image types whose metadata (EXIF, including GPS) gets removed before storing. */
export const STRIPPABLE_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const MAX_FILE_NAME_LENGTH = 120;

/** Keeps only the name itself, without paths and control characters. Falls back to "beleg". */
export function sanitizeFileName(fileName: string): string {
  const baseName = fileName.split(/[\\/]/).at(-1) ?? "";
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "")
    .replace(/^\.+/, "")
    .trim();
  return cleaned.slice(-MAX_FILE_NAME_LENGTH) || "beleg";
}
