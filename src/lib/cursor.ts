import { AppError } from "./errors";

export type Cursor = { at: Date; id: string };

/** A cursor holds position values, not a row reference, so deleted rows cannot break paging. */
export function encodeCursor({ at, id }: Cursor): string {
  return Buffer.from(`${at.toISOString()}|${id}`).toString("base64url");
}

export function decodeCursor(cursor: string): Cursor {
  const [timestamp = "", id = ""] = Buffer.from(cursor, "base64url").toString().split("|");
  const at = new Date(timestamp);
  if (Number.isNaN(at.getTime()) || id === "") {
    throw new AppError("VALIDATION_ERROR", 400, "Die Eingabe ist ungültig.");
  }
  return { at, id };
}
