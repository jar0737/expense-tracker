import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { env } from "@/lib/env";
import { PASSWORD_MIN_LENGTH, passwordSchema, WEAK_PASSWORD_MESSAGE } from "@/lib/validation";
import { prisma } from "@/server/db";
import { sendMailInBackground } from "@/server/mail/send";
import { passwordResetMail, verificationMail } from "@/server/mail/templates";
import { clearRateLimit, consumeRateLimit, rateLimitKey } from "@/server/services/rate-limit";
import { createStarterData } from "@/server/services/user-setup";

const DAY_SECONDS = 24 * 60 * 60;

/** Failed attempts per path, address and e-mail. */
const AUTH_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 };

const RATE_LIMITED_PATHS = new Set([
  "/sign-in/email",
  "/sign-up/email",
  "/request-password-reset",
  "/send-verification-email",
]);

const PASSWORD_FIELD_BY_PATH: Record<string, "password" | "newPassword"> = {
  "/sign-up/email": "password",
  "/reset-password": "newPassword",
  "/change-password": "newPassword",
};

/**
 * The last forwarded address is the one our own proxy added; earlier ones come from the client.
 * Without a proxy the framework's own socket address is used.
 */
function clientIp(headers: Headers | undefined): string {
  const forwarded = headers?.get("x-forwarded-for");
  return forwarded?.split(",").at(-1)?.trim() || "unknown";
}

function attemptKey(path: string, headers: Headers | undefined, email: unknown): string {
  return rateLimitKey(
    "auth",
    path,
    clientIp(headers),
    String(email ?? "")
      .trim()
      .toLowerCase(),
  );
}

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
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
        if (!(await consumeRateLimit(key, AUTH_LIMIT)).allowed) {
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
    }),
    after: createAuthMiddleware(async (ctx) => {
      // A successful login frees the counter, so only failed attempts add up.
      if (ctx.request && ctx.path === "/sign-in/email" && ctx.context.newSession) {
        await clearRateLimit(attemptKey(ctx.path, ctx.headers, ctx.body?.email));
      }
    }),
  },
});
