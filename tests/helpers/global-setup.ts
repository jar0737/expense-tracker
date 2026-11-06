import { execSync } from "node:child_process";
import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";

export const TEST_BUCKET = "receipts-test";

function s3Client() {
  return new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? "",
      secretAccessKey: process.env.S3_SECRET_KEY ?? "",
    },
    forcePathStyle: true,
  });
}

async function emptyBucket(client: S3Client) {
  for (;;) {
    const { Contents } = await client.send(new ListObjectsV2Command({ Bucket: TEST_BUCKET }));
    if (!Contents?.length) return;
    await client.send(
      new DeleteObjectsCommand({
        Bucket: TEST_BUCKET,
        Delete: { Objects: Contents.map(({ Key }) => ({ Key })) },
      }),
    );
  }
}

/** Prepares the test database and the test bucket, and empties the bucket after the run. */
export default async function setup() {
  execSync("pnpm exec prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL_TEST },
    stdio: "pipe",
  });

  const client = s3Client();
  await client.send(new CreateBucketCommand({ Bucket: TEST_BUCKET })).catch((error: Error) => {
    if (error.name !== "BucketAlreadyOwnedByYou" && error.name !== "BucketAlreadyExists") {
      throw error;
    }
  });
  await emptyBucket(client);

  return async () => {
    await emptyBucket(client);
  };
}
