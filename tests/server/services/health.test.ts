import { afterAll, describe, expect, it } from "vitest";
import { createPrismaClient, prisma } from "@/server/db";
import { isDatabaseReachable } from "@/server/services/health";

describe("isDatabaseReachable", () => {
  const unreachable = createPrismaClient("postgresql://nobody:nothing@127.0.0.1:1/none");

  afterAll(async () => {
    await unreachable.$disconnect();
    await prisma.$disconnect();
  });

  it("is true for the real database", async () => {
    expect(await isDatabaseReachable()).toBe(true);
  });

  it("is false when the database cannot be reached", async () => {
    expect(await isDatabaseReachable(unreachable)).toBe(false);
  });
});
