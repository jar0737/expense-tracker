import { z } from "zod";

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

const envSchema = z.object({
  DATABASE_URL: z.url(),
  // Only the test suite needs this one, so production does not have to set it.
  DATABASE_URL_TEST: z.preprocess(emptyToUndefined, z.url().optional()),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535),
  SMTP_USER: z.preprocess(emptyToUndefined, z.string().optional()),
  SMTP_PASS: z.preprocess(emptyToUndefined, z.string().optional()),
  MAIL_FROM: z.string().min(1),
  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(16),
  APP_TIMEZONE: z.literal("Europe/Berlin"),
  // Development and tests only: a fixed "now" such as 2026-10-12T10:00:00+02:00 (src/lib/clock.ts).
  APP_FIXED_TIME: z.preprocess(emptyToUndefined, z.iso.datetime({ offset: true }).optional()),
  LOG_LEVEL: z.preprocess(
    emptyToUndefined,
    z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  ),
});

export type Env = z.infer<typeof envSchema>;

/** Validates the given variables. The error names the variables but never their values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => {
    const name = issue.path.join(".");
    const value = source[name];
    return value === undefined || value === "" ? `  ${name}: fehlt` : `  ${name}: ungültiger Wert`;
  });
  throw new Error(`Die Konfiguration in .env ist nicht vollständig:\n${problems.join("\n")}`);
}

export const env = parseEnv(process.env);
