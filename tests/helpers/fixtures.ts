import { randomUUID } from "node:crypto";
import { atBerlinTime, monthOf } from "@/lib/dates";
import { prisma } from "@/server/db";
import { createStarterData } from "@/server/services/user-setup";
import { BASE_URL } from "./auth";

/** A user with settings and starter categories, without the cost of hashing a password. */
export async function createUser(email = `${randomUUID()}@example.com`): Promise<string> {
  const { id } = await prisma.user.create({
    data: { id: randomUUID(), name: "Testperson", email, emailVerified: true },
  });
  await createStarterData(id);
  return id;
}

export async function categoryIdOf(userId: string, name: string): Promise<string> {
  const { id } = await prisma.category.findFirstOrThrow({ where: { userId, name } });
  return id;
}

export async function addExpense(
  userId: string,
  categoryId: string,
  amountCents: number,
  day = "2026-10-12",
) {
  const bookedAt = atBerlinTime(day);
  return prisma.transaction.create({
    data: {
      userId,
      categoryId,
      amountCents,
      bookedAt,
      type: "EXPENSE",
      month: monthOf(bookedAt),
      description: "Testbuchung",
    },
  });
}

export function apiRequest(
  path: string,
  options: { method?: string; cookie?: string; body?: unknown } = {},
): Request {
  return new Request(`${BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      origin: BASE_URL,
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...(options.body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

export function routeParams<P>(params: P): { params: Promise<P> } {
  return { params: Promise.resolve(params) };
}

export async function addBudget(categoryId: string, amountCents: number, effectiveFrom: string) {
  return prisma.categoryBudget.create({ data: { categoryId, amountCents, effectiveFrom } });
}

/** A savings goal. Its start amount becomes a START transfer, as in the app. */
export async function addGoal(
  userId: string,
  name: string,
  options: {
    sharePct?: number;
    targetCents?: number;
    startCents?: number;
    targetDate?: string;
  } = {},
): Promise<string> {
  const { id } = await prisma.savingsGoal.create({
    data: {
      userId,
      name,
      targetCents: options.targetCents ?? 500000,
      targetDate: atBerlinTime(options.targetDate ?? "2027-06-30"),
      sharePct: options.sharePct ?? 100,
    },
  });
  if (options.startCents) {
    await prisma.savingsTransfer.create({
      data: { goalId: id, month: "2026-01", amountCents: options.startCents, source: "START" },
    });
  }
  return id;
}
