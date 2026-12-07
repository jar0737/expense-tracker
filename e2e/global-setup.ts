import { execSync } from "node:child_process";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { Client } from "pg";
import { E2E_BUCKET, E2E_DATABASE_URL, E2E_SERVER_ENV } from "./env";

/** Creates the e2e database if needed, brings it to the latest schema and loads the seed data. */
export default async function globalSetup() {
  const admin = new URL(E2E_DATABASE_URL);
  admin.pathname = "/postgres";
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = 'expenses_e2e'");
  if (exists.rowCount === 0) await client.query("CREATE DATABASE expenses_e2e");
  await client.end();

  const s3 = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? "",
      secretAccessKey: process.env.S3_SECRET_KEY ?? "",
    },
    forcePathStyle: true,
  });
  await s3.send(new CreateBucketCommand({ Bucket: E2E_BUCKET })).catch((error: Error) => {
    if (error.name !== "BucketAlreadyOwnedByYou" && error.name !== "BucketAlreadyExists")
      throw error;
  });

  const env = { ...process.env, ...E2E_SERVER_ENV };
  execSync("pnpm exec prisma migrate deploy", { env, stdio: "pipe" });
  execSync("pnpm exec tsx prisma/seed.ts", { env, stdio: "pipe" });

  // Counters of earlier runs would lock the demo user out of this one.
  const e2e = new Client({ connectionString: E2E_DATABASE_URL });
  await e2e.connect();
  await e2e.query('DELETE FROM "RateLimit"');
  await e2e.end();
}
