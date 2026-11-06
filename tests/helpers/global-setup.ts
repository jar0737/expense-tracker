import { execSync } from "node:child_process";

/** Applies all migrations to the test database once before the test run. */
export default function setup() {
  execSync("pnpm exec prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL_TEST },
    stdio: "pipe",
  });
}
