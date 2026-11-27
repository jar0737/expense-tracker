import { config as loadDotenv } from "dotenv";

loadDotenv({ quiet: true });

/** End-to-end tests run against their own database, bucket and port, apart from development. */
export const E2E_PORT = 3300;
export const E2E_URL = `http://localhost:${E2E_PORT}`;
export const E2E_BUCKET = "receipts-e2e";
export const MAILPIT_URL = "http://localhost:8025";

function e2eDatabaseUrl(): string {
  const base = process.env.DATABASE_URL;
  if (!base)
    throw new Error("DATABASE_URL fehlt. Lege eine .env nach dem Muster von .env.example an.");
  const url = new URL(base);
  url.pathname = "/expenses_e2e";
  return url.toString();
}

export const E2E_DATABASE_URL = e2eDatabaseUrl();

/** The environment of the app server under test. */
export const E2E_SERVER_ENV: Record<string, string> = {
  DATABASE_URL: E2E_DATABASE_URL,
  BETTER_AUTH_URL: E2E_URL,
  S3_BUCKET: E2E_BUCKET,
  LOG_LEVEL: "warn",
  // The seed month as on the mockup: Monday, 12 October 2026.
  APP_FIXED_TIME: "2026-10-12T10:00:00+02:00",
  PORT: String(E2E_PORT),
};
