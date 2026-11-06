import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/server/db";

export async function isDatabaseReachable(client: PrismaClient = prisma): Promise<boolean> {
  try {
    await client.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
