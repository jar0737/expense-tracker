import { addMonths, monthOf } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { prisma } from "@/server/db";
import { budgetForMonth, buildBudgetOverview, utilizationPct } from "@/server/domain/budget";
import { currentTime } from "@/lib/clock";

async function expenseCategories(userId: string) {
  return prisma.category.findMany({
    where: { userId, kind: "EXPENSE" },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { budgets: true },
  });
}

async function spendingByCategory(userId: string, months: string[]) {
  const rows = await prisma.transaction.groupBy({
    by: ["categoryId", "month"],
    where: { userId, type: "EXPENSE", month: { in: months } },
    _sum: { amountCents: true },
  });
  const spending = new Map<string, number>();
  for (const row of rows) {
    spending.set(`${row.categoryId}|${row.month}`, row._sum.amountCents ?? 0);
  }
  return (categoryId: string, month: string) => spending.get(`${categoryId}|${month}`) ?? 0;
}

export async function getBudgetMonth(userId: string, month: string) {
  const [categories, spentIn, settings] = await Promise.all([
    expenseCategories(userId),
    spendingByCategory(userId, [month]),
    prisma.userSettings.findUniqueOrThrow({ where: { userId } }),
  ]);
  const budgets = budgetForMonth(
    categories.flatMap((category) => category.budgets),
    month,
  );

  const visible = categories
    .map((category) => ({
      id: category.id,
      name: category.name,
      color: category.color,
      archived: category.archivedAt !== null,
      budgetCents: budgets.get(category.id) ?? 0,
      spentCents: spentIn(category.id, month),
    }))
    // Archived categories only stay visible in months that have bookings for them.
    .filter((category) => !category.archived || category.spentCents > 0)
    .map(({ archived: _archived, ...category }) => category);

  return { month, ...buildBudgetOverview(visible, settings) };
}

/** Sets budgets from this month on. Past months stay as they were closed. */
export async function setBudgets(
  userId: string,
  month: string,
  items: { categoryId: string; amountCents: number }[],
  now = currentTime(),
) {
  if (month < monthOf(now)) {
    throw new AppError("MONTH_CLOSED", 409, "Vergangene Monate lassen sich nicht mehr ändern.");
  }
  const ids = items.map((item) => item.categoryId);
  const owned = await prisma.category.count({
    where: { id: { in: ids }, userId, kind: "EXPENSE", archivedAt: null },
  });
  if (owned !== new Set(ids).size) {
    throw new AppError("NOT_FOUND", 404, "Kategorie nicht gefunden.");
  }

  await prisma.$transaction(
    items.map(({ categoryId, amountCents }) =>
      prisma.categoryBudget.upsert({
        where: { categoryId_effectiveFrom: { categoryId, effectiveFrom: month } },
        create: { categoryId, effectiveFrom: month, amountCents },
        update: { amountCents },
      }),
    ),
  );
  return getBudgetMonth(userId, month);
}

/** Utilization per category over the closed months, oldest first. Without a budget: null. */
export async function getBudgetHistory(userId: string, count: number, now = currentTime()) {
  const currentMonth = monthOf(now);
  const months = Array.from({ length: count }, (_, index) =>
    addMonths(currentMonth, index - count),
  );
  const [categories, spentIn] = await Promise.all([
    expenseCategories(userId),
    spendingByCategory(userId, months),
  ]);
  const budgetsByMonth = months.map((month) =>
    budgetForMonth(
      categories.flatMap((category) => category.budgets),
      month,
    ),
  );

  return {
    months,
    categories: categories
      .map((category) => ({
        id: category.id,
        name: category.name,
        color: category.color,
        archived: category.archivedAt !== null,
        utilizationPct: months.map((month, index) => {
          const budget = budgetsByMonth[index]!.get(category.id) ?? 0;
          return budget > 0 ? utilizationPct(spentIn(category.id, month), budget) : null;
        }),
      }))
      .filter(
        (category) => !category.archived || category.utilizationPct.some((value) => value !== null),
      )
      .map(({ archived: _archived, ...category }) => category),
  };
}
