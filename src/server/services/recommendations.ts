import { addMonths, monthOf } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { prisma } from "@/server/db";
import { budgetForMonth } from "@/server/domain/budget";
import { recommendBudgets } from "@/server/domain/recommendations";
import { setBudgets } from "./budgets";
import { closedMonthsWithData } from "./forecast";
import { currentTime } from "@/lib/clock";

const MIN_MONTHS = 3;
const DISMISS_MONTHS = 3;

export async function getRecommendations(userId: string, now = currentTime()) {
  const months = await closedMonthsWithData(userId, now);
  if (months.length < MIN_MONTHS) {
    return {
      ...recommendBudgets([]),
      reason: "Für Empfehlungen braucht es mindestens 3 abgeschlossene Monate.",
    };
  }

  const currentMonth = monthOf(now);
  const [categories, rows, dismissals] = await Promise.all([
    prisma.category.findMany({
      where: { userId, kind: "EXPENSE", archivedAt: null },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { budgets: true },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId", "month"],
      where: { userId, type: "EXPENSE", month: { in: months } },
      _sum: { amountCents: true },
    }),
    prisma.recommendationDismissal.findMany({
      where: { userId, until: { gt: currentMonth } },
      select: { categoryId: true },
    }),
  ]);
  const spent = new Map(
    rows.map((row) => [`${row.categoryId}|${row.month}`, row._sum.amountCents ?? 0]),
  );
  const dismissed = new Set(dismissals.map((dismissal) => dismissal.categoryId));
  const nextMonth = addMonths(currentMonth, 1);

  const budgetIn = (budgets: (typeof categories)[number]["budgets"], id: string, month: string) =>
    budgetForMonth(budgets, month).get(id) ?? 0;
  return {
    ...recommendBudgets(
      categories
        .filter((category) => !dismissed.has(category.id))
        .map(({ id, name, budgets }) => ({
          id,
          name,
          currentCents: budgetIn(budgets, id, nextMonth),
          months: months.map((month) => ({
            spentCents: spent.get(`${id}|${month}`) ?? 0,
            budgetCents: budgetIn(budgets, id, month),
          })),
        })),
    ),
    reason: null,
  };
}

/** Sets the new budgets from next month on. */
export function applyRecommendations(
  userId: string,
  items: { categoryId: string; amountCents: number }[],
  now = currentTime(),
) {
  return setBudgets(userId, addMonths(monthOf(now), 1), items, now);
}

/** Hides the recommendation for a category until the given month begins. */
export async function dismissRecommendation(
  userId: string,
  categoryId: string,
  now = currentTime(),
) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId, kind: "EXPENSE" },
    select: { id: true },
  });
  if (!category) throw new AppError("NOT_FOUND", 404, "Kategorie nicht gefunden.");

  const until = addMonths(monthOf(now), DISMISS_MONTHS);
  await prisma.recommendationDismissal.upsert({
    where: { userId_categoryId: { userId, categoryId } },
    create: { userId, categoryId, until },
    update: { until },
  });
  return { categoryId, until };
}
