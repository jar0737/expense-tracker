import { AppError } from "@/lib/errors";
import { auth } from "./auth";

export type SessionUser = { id: string; email: string; name: string };

/** The signed-in user of a request. Every protected endpoint starts with this. */
export async function requireUser(request: Request): Promise<SessionUser> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    throw new AppError("UNAUTHENTICATED", 401, "Bitte melde dich an.");
  }
  if (!session.user.emailVerified) {
    throw new AppError("EMAIL_NOT_VERIFIED", 403, "Bitte bestätige zuerst deine E-Mail-Adresse.");
  }
  return { id: session.user.id, email: session.user.email, name: session.user.name };
}
