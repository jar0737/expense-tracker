import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

const valid = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
  SMTP_HOST: "localhost",
  SMTP_PORT: "1025",
  SMTP_USER: "",
  SMTP_PASS: "",
  MAIL_FROM: "a@example.com",
  S3_ENDPOINT: "http://localhost:9000",
  S3_REGION: "us-east-1",
  S3_BUCKET: "receipts",
  S3_ACCESS_KEY: "key",
  S3_SECRET_KEY: "secret",
  CRON_SECRET: "y".repeat(16),
  APP_TIMEZONE: "Europe/Berlin",
};

const required = Object.keys(valid).filter((key) => key !== "SMTP_USER" && key !== "SMTP_PASS");

describe("parseEnv", () => {
  it("accepts a complete configuration and converts types", () => {
    const env = parseEnv(valid);
    expect(env.SMTP_PORT).toBe(1025);
    expect(env.SMTP_USER).toBeUndefined();
  });

  it.each(required)("names %s when it is missing", (name) => {
    expect(() => parseEnv({ ...valid, [name]: undefined })).toThrow(`${name}: fehlt`);
  });

  it("names invalid variables without printing their values", () => {
    const parse = () => parseEnv({ ...valid, BETTER_AUTH_SECRET: "too-short-secret" });
    expect(parse).toThrow("BETTER_AUTH_SECRET: ungültiger Wert");
    expect(parse).not.toThrow("too-short-secret");
  });
});
