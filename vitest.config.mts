import path from "node:path";
import { config as loadDotenv } from "dotenv";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

loadDotenv({ quiet: true });

const testDatabaseUrl = process.env.DATABASE_URL_TEST;
if (!testDatabaseUrl) {
  throw new Error("DATABASE_URL_TEST fehlt. Lege eine .env nach dem Muster von .env.example an.");
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    globalSetup: ["tests/helpers/global-setup.ts"],
    // All test files share one real database.
    fileParallelism: false,
    // App code must never reach the development database or bucket during tests.
    // Tests that check log lines switch logging on for themselves.
    env: { DATABASE_URL: testDatabaseUrl, S3_BUCKET: "receipts-test", LOG_LEVEL: "silent" },
  },
});
