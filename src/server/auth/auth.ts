import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { env } from "@/lib/env";
import { PASSWORD_MIN_LENGTH, passwordSchema, WEAK_PASSWORD_MESSAGE } from "@/lib/validation";
import { clientIp } from "@/server/client-ip";
import { prisma } from "@/server/db";
import { betterAuthLogger } from "@/server/log";
import { sendMailInBackground } from "@/server/mail/send";
import { passwordResetMail, verificationMail } from "@/server/mail/templates";
import { AUTH_IP_LIMIT, AUTH_LIMIT } from "@/server/rate-limits";
import { clearRateLimit, consumeRateLimit, rateLimitKey } from "@/server/services/rate-limit";
import { createStarterData } from "@/server/services/user-setup";

const DAY_SECONDS = 24 * 60 * 60;

const RATE_LIMITED_PATHS = new Set([
  "/sign-in/email",
  "/sign-up/email",
  "/request-password-reset",
  "/send-verification-email",
  // Sends a mail to any address, or checks the current password.
  "/change-email",
  "/change-password",
]);

/** A success proves the attempt was legitimate, so only failures add up. */
const CLEARED_ON_SUCCESS = new Set(["/sign-in/email", "/change-password"]);

const PASSWORD_FIELD_BY_PATH: Record<string, "password" | "newPassword"> = {
  "/sign-up/email": "password",
  "/reset-password": "newPassword",
  "/change-password": "newPassword",
};

function attemptKey(path: string, headers: Headers | undefined, email: unknown): string {
  return rateLimitKey(
    "auth",
    path,
    clientIp(headers) ?? "unknown",
    String(email ?? "")
      .trim()
      .toLowerCase(),
  );
}

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  logger: betterAuthLogger,
  // Better Auth turns these checks off in test runs unless they are set explicitly.
  advanced: { disableOriginCheck: false, disableCSRFCheck: false },
  session: {
    expiresIn: 30 * DAY_SECONDS,
    updateAge: DAY_SECONDS,
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      sendMailInBackground(passwordResetMail(user.email, user.name, url));
    },
  },
  user: {
    // The verification mail goes to the new address; until then the old one stays.
    changeEmail: { enabled: true },
  },
  emailVerification: {
    expiresIn: DAY_SECONDS,
    sendVerificationEmail: async ({ user, url }) => {
      sendMailInBackground(verificationMail(user.email, user.name, url));
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await createStarterData(user.id);
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Only requests from outside have a request object; server-side calls are not limited.
      if (ctx.request && RATE_LIMITED_PATHS.has(ctx.path)) {
        const key = attemptKey(ctx.path, ctx.headers, ctx.body?.email);
        const ip = clientIp(ctx.headers);
        const allowed =
          (await consumeRateLimit(key, AUTH_LIMIT)).allowed &&
          (!ip || (await consumeRateLimit(rateLimitKey("ip-auth", ip), AUTH_IP_LIMIT)).allowed);
        if (!allowed) {
          throw new APIError("TOO_MANY_REQUESTS", { code: "TOO_MANY_REQUESTS" });
        }
      }

      const passwordField = PASSWORD_FIELD_BY_PATH[ctx.path];
      if (passwordField && !passwordSchema.safeParse(ctx.body?.[passwordField]).success) {
        throw new APIError("BAD_REQUEST", {
          code: "WEAK_PASSWORD",
          message: WEAK_PASSWORD_MESSAGE,
        });
      }

      // Whoever else is signed in must not stay signed in, whatever the client asks for.
      if (ctx.path === "/change-password") {
        return { context: { ...ctx, body: { ...ctx.body, revokeOtherSessions: true } } };
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.request && CLEARED_ON_SUCCESS.has(ctx.path) && ctx.context.newSession) {
        await clearRateLimit(attemptKey(ctx.path, ctx.headers, ctx.body?.email));
      }
    }),
  },
});
