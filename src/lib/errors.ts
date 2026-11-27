/**
 * An expected error with code, status and a German message for users. Shared by server and
 * client, so nothing here may import from src/server; the API answer is built in
 * src/server/error-response.ts.
 */
export class AppError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}
