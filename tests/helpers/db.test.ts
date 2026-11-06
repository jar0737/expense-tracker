import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { resetDb } from "./db";

describe("resetDb", () => {
  afterAll(async () => {
    await prisma.$executeRaw`DROP TABLE IF EXISTS reset_db_probe`;
    await prisma.$disconnect();
  });

  it("empties tables", async () => {
    await prisma.$executeRaw`CREATE TABLE reset_db_probe (id int)`;
    await prisma.$executeRaw`INSERT INTO reset_db_probe VALUES (1)`;

    await resetDb();

    const rows = await prisma.$queryRaw<{ count: bigint }[]>`SELECT count(*) FROM reset_db_probe`;
    expect(rows[0]?.count).toBe(0n);
  });

  it("runs against the test database", async () => {
    const rows = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    expect(rows[0]?.name).toBe("expenses_test");
  });
});
