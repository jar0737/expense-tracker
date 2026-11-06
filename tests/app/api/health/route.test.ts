import { afterAll, describe, expect, it } from "vitest";
import { GET } from "@/app/api/health/route";
import { prisma } from "@/server/db";

describe("GET /api/health", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("answers 200 with ok when the database responds", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });
});
