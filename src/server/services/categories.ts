import type { CategoryKind } from "@/generated/prisma/client";
import { monthOf } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { INCOME_COLOR } from "@/lib/palette";
import { prisma } from "@/server/db";
import { budgetForMonth } from "@/server/domain/budget";
import { nextFreeColor } from "@/server/domain/categories";
import { currentTime } from "@/lib/clock";

const DUPLICATE_MESSAGE = "Diese Kategorie gibt es schon.";

function notFound() {
  return new AppError("NOT_FOUND", 404, "Kategorie nicht gefunden.");
}

function hasPrismaCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

function rethrowDuplicate(error: unknown): never {
  if (hasPrismaCode(error, "P2002")) throw new AppError("CONFLICT", 409, DUPLICATE_MESSAGE);
  throw error;
}

export async function listCategories(userId: string, kind?: CategoryKind, now = currentTime()) {
  const categories = await prisma.category.findMany({
    where: { userId, kind, archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { budgets: true },
  });
  const budgets = budgetForMonth(
    categories.flatMap((category) => category.budgets),
    monthOf(now),
  );
  return categories.map(({ budgets: _budgets, userId: _userId, ...category }) => ({
    ...category,
    budgetCents: budgets.get(category.id) ?? 0,
  }));
}

export async function createCategory(
  userId: string,
  input: { name: string; kind: CategoryKind; color?: string; budgetCents?: number },
  now = currentTime(),
) {
  if (input.kind === "INCOME" && input.budgetCents !== undefined) {
    throw new AppError("VALIDATION_ERROR", 400, "Einnahmen haben kein Budget.");
  }
  const siblings = await prisma.category.findMany({
    where: { userId, kind: input.kind, archivedAt: null },
    select: { color: true, sortOrder: true },
  });
  const defaultColor =
    input.kind === "INCOME" ? INCOME_COLOR : nextFreeColor(siblings.map(({ color }) => color));

  const { userId: _userId, ...category } = await prisma.category
    .create({
      data: {
        userId,
        name: input.name,
        kind: input.kind,
        color: input.color ?? defaultColor,
        sortOrder: Math.max(-1, ...siblings.map(({ sortOrder }) => sortOrder)) + 1,
        budgets:
          input.budgetCents === undefined
            ? undefined
            : { create: { effectiveFrom: monthOf(now), amountCents: input.budgetCents } },
      },
    })
    .catch(rethrowDuplicate);
  return { ...category, budgetCents: input.budgetCents ?? 0 };
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  input: { name?: string; color?: string; sortOrder?: number },
) {
  const { count } = await prisma.category
    .updateMany({ where: { id: categoryId, userId }, data: input })
    .catch(rethrowDuplicate);
  if (count === 0) throw notFound();

  const { userId: _userId, ...category } = await prisma.category.findUniqueOrThrow({
    where: { id: categoryId },
  });
  return category;
}

/**
 * Deletes a category. If bookings, rules or templates use it, they move to `moveTo` first;
 * without a target the answer is 409 with the counts, so the dialog can name them.
 */
export async function deleteCategory(userId: string, categoryId: string, moveTo?: string) {
  await prisma
    .$transaction(async (tx) => {
      const category = await tx.category.findFirst({ where: { id: categoryId, userId } });
      if (!category) throw notFound();

      const where = { userId, categoryId };
      const [transactionCount, ruleCount, templateCount] = await Promise.all([
        tx.transaction.count({ where }),
        tx.recurringRule.count({ where }),
        tx.template.count({ where }),
      ]);

      if (moveTo === undefined) {
        if (transactionCount + ruleCount + templateCount > 0) {
          throw new AppError(
            "CATEGORY_IN_USE",
            409,
            "Diese Kategorie wird noch benutzt. Wähle eine andere Kategorie für die Einträge.",
            { transactionCount, ruleCount, templateCount },
          );
        }
      } else {
        if (moveTo === categoryId) {
          throw new AppError(
            "VALIDATION_ERROR",
            400,
            "Die Zielkategorie muss eine andere Kategorie sein.",
          );
        }
        const target = await tx.category.findFirst({
          where: { id: moveTo, userId, archivedAt: null },
        });
        if (!target) throw notFound();
        if (target.kind !== category.kind) {
          throw new AppError(
            "VALIDATION_ERROR",
            400,
            "Die Zielkategorie muss von derselben Art sein.",
          );
        }
        const data = { categoryId: moveTo };
        await tx.transaction.updateMany({ where, data });
        await tx.recurringRule.updateMany({ where, data });
        await tx.template.updateMany({ where, data });
      }

      await tx.alert.updateMany({ where, data: { categoryId: moveTo ?? null } });
      await tx.recommendationDismissal.deleteMany({ where });
      await tx.category.delete({ where: { id: categoryId } });
    })
    .catch((error: unknown) => {
      // A booking arrived between the check and the delete.
      if (hasPrismaCode(error, "P2003")) {
        throw new AppError("CATEGORY_IN_USE", 409, "Diese Kategorie wird noch benutzt.");
      }
      throw error;
    });
}
