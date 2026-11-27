import { createAuthClient } from "better-auth/react";

/** Better Auth in the browser: sign-in, registration, sign-out and password reset. */
export const authClient = createAuthClient();

/** German messages for the codes Better Auth answers with, as the API does. */
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-Mail-Adresse oder Passwort stimmt nicht.",
  EMAIL_NOT_VERIFIED: "Bitte bestätige zuerst deine E-Mail-Adresse.",
  USER_ALREADY_EXISTS:
    "Mit dieser Adresse gibt es schon ein Konto. Melde dich an oder setz dein Passwort zurück.",
  INVALID_TOKEN: "Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.",
  TOKEN_EXPIRED: "Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.",
  TOO_MANY_REQUESTS: "Zu viele Versuche. Bitte warte 15 Minuten und versuche es dann noch einmal.",
};

interface AuthError {
  code?: string;
  message?: string;
  status?: number;
  /** Our server answers in the API format, which the client puts here. */
  error?: { code?: string; message?: string };
}

/** The code of an error from the auth client, whether in the API format or Better Auth's own. */
export function authCode(error: AuthError | null): string | undefined {
  return error?.error?.code ?? error?.code;
}

export function authMessage(error: AuthError | null): string {
  if (!error) return "";
  const code = authCode(error);
  if (code && MESSAGES[code]) return MESSAGES[code]!;
  if (error.status === 429) return MESSAGES.TOO_MANY_REQUESTS!;
  // The server already translates its own errors into German.
  return (
    error.error?.message ||
    error.message ||
    "Das hat nicht geklappt. Bitte versuche es noch einmal."
  );
}
