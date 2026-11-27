import type { Alert, Prisma, Transaction } from "@/generated/prisma/client";
import { berlinDay, monthOf } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { decodeCursor, encodeCursor } from "@/lib/cursor";
import { formatShortEUR } from "@/lib/money";
import { prisma } from "@/server/db";
import { findAnomalyWindows } from "@/server/domain/anomaly";
import { budgetForMonth, categoryStatus, utilizationPct } from "@/server/domain/budget";
import { lockUser } from "./user-lock";
import { currentTime } from "@/lib/clock";

type Db = Prisma.TransactionClient;

const HOUR_MS = 3_600_000;

type BudgetPayload = {
  spentCents: number;
  budgetCents: number;
  pct: number;
  thresholdPct: number;
};

type AnomalyPayload = {
  count: number;
  totalCents: number;
  from: string;
  to: string;
  minCents: number;
  /** The window from the settings, or the real period once windows were merged. */
  spanHours: number;
};

function messageOf(alert: Alert, categoryName: string): string {
  if (alert.kind === "ANOMALY") {
    const { count, minCents, spanHours, totalCents } = alert.payload as AnomalyPayload;
    return `${count} Ausgaben über ${formatShortEUR(minCents)} innerhalb von ${spanHours} Stunden, zusammen ${formatShortEUR(totalCents)}.`;
  }
  const { spentCents, budgetCents, pct, thresholdPct } = alert.payload as BudgetPayload;
  return alert.kind === "BUDGET_EXCEEDED"
    ? `${categoryName} überschritten, ${formatShortEUR(spentCents)} von ${formatShortEUR(budgetCents)} ausgegeben.`
    : `${categoryName} bei ${pct} %, deine Warnschwelle liegt bei ${thresholdPct} %.`;
}

async function toDtos(userId: string, alerts: Alert[], db: Db = prisma) {
  const ids = alerts.map((alert) => alert.categoryId).filter((id) => id !== null);
  const categories = await db.category.findMany({
    where: { userId, id: { in: ids } },
    select: { id: true, name: true },
  });
  const nameOf = new Map(categories.map((category) => [category.id, category.name]));
  return alerts.map((alert) => ({
    id: alert.id,
    kind: alert.kind,
    month: alert.month,
    categoryId: alert.categoryId,
    transactionIds: alert.transactionIds,
    message: messageOf(alert, nameOf.get(alert.categoryId ?? "") ?? "Eine Kategorie"),
    createdAt: alert.createdAt.toISOString(),
    acknowledged: alert.acknowledgedAt !== null,
  }));
}

export type AlertDto = Awaited<ReturnType<typeof toDtos>>[number];

export async function listAlerts(
  userId: string,
  filter: { open?: boolean; cursor?: string; limit: number },
) {
  const after = filter.cursor ? decodeCursor(filter.cursor) : null;
  const rows = await prisma.alert.findMany({
    where: {
      userId,
      ...(filter.open ? { acknowledgedAt: null } : {}),
      ...(after
        ? {
            OR: [{ createdAt: { lt: after.at } }, { createdAt: after.at, id: { lt: after.id } }],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: filter.limit + 1,
  });
  const page = rows.slice(0, filter.limit);
  const last = page.at(-1);
  return {
    items: await toDtos(userId, page),
    nextCursor:
      rows.length > filter.limit && last ? encodeCursor({ at: last.createdAt, id: last.id }) : null,
  };
}

/** Open alerts for a month's overview. Unusual spending concerns the user in every month. */
export async function openAlertsFor(userId: string, month: string) {
  const alerts = await prisma.alert.findMany({
    where: { userId, acknowledgedAt: null, OR: [{ month }, { kind: "ANOMALY" }] },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return toDtos(userId, alerts);
}

export async function acknowledgeAlert(userId: string, alertId: string, now = currentTime()) {
  const alert = await prisma.alert.findFirst({ where: { id: alertId, userId } });
  if (!alert) throw new AppError("NOT_FOUND", 404, "Warnung nicht gefunden.");
  const updated = await prisma.alert.update({
    where: { id: alertId },
    data: { acknowledgedAt: alert.acknowledgedAt ?? now },
  });
  return (await toDtos(userId, [updated]))[0]!;
}

/** The bookings that belong to an open alert about unusual spending. */
export async function flaggedTransactionIds(userId: string): Promise<Set<string>> {
  const alerts = await prisma.alert.findMany({
    where: { userId, kind: "ANOMALY", acknowledgedAt: null },
    select: { transactionIds: true },
  });
  return new Set(alerts.flatMap((alert) => alert.transactionIds));
}

type Settings = {
  warnThresholdPct: number;
  anomalyEnabled: boolean;
  anomalyCount: number;
  anomalyMinCents: number;
  anomalyWindowHours: number;
};

export type WrittenTransaction = Pick<
  Transaction,
  "id" | "type" | "categoryId" | "month" | "bookedAt" | "recurringRuleId"
>;

async function budgetAlert(
  tx: Db,
  userId: string,
  categoryId: string,
  month: string,
  settings: Settings,
  now: Date,
): Promise<Alert | null> {
  const where = { userId, categoryId, month, type: "EXPENSE" as const };
  const budgets = await tx.categoryBudget.findMany({ where: { categoryId, category: { userId } } });
  const spent = await tx.transaction.aggregate({ where, _sum: { amountCents: true } });
  const variable = await tx.transaction.count({ where: { ...where, recurringRuleId: null } });

  const budgetCents = budgetForMonth(budgets, month).get(categoryId) ?? 0;
  const spentCents = spent._sum.amountCents ?? 0;
  // Without a budget there is nothing to exceed.
  if (budgetCents === 0) return null;

  const status = categoryStatus(spentCents, budgetCents, settings.warnThresholdPct);
  // Fixed costs that fill their budget to the cent, such as the rent, are planned that way.
  if (status === "OK" || (status === "FULL" && variable === 0)) return null;

  const kind = status === "OVER" ? "BUDGET_EXCEEDED" : "BUDGET_THRESHOLD";
  const existing = await tx.alert.findMany({
    where: {
      userId,
      categoryId,
      month,
      kind: { in: kind === "BUDGET_EXCEEDED" ? [kind] : [kind, "BUDGET_EXCEEDED"] },
    },
    select: { id: true },
  });
  if (existing.length > 0) return null;

  if (kind === "BUDGET_EXCEEDED") {
    // The stronger alert replaces an open weaker one.
    await tx.alert.updateMany({
      where: { userId, categoryId, month, kind: "BUDGET_THRESHOLD", acknowledgedAt: null },
      data: { acknowledgedAt: now },
    });
  }
  return tx.alert.create({
    data: {
      userId,
      kind,
      month,
      categoryId,
      payload: {
        spentCents,
        budgetCents,
        pct: utilizationPct(spentCents, budgetCents),
        thresholdPct: settings.warnThresholdPct,
      } satisfies BudgetPayload,
    },
  });
}

async function anomalyAlerts(
  tx: Db,
  userId: string,
  written: WrittenTransaction[],
  settings: Settings,
): Promise<Alert[]> {
  // Fixed costs are expected and never unusual.
  const variable = written.filter((row) => row.recurringRuleId === null);
  if (!settings.anomalyEnabled || variable.length === 0) return [];

  const { anomalyCount: count, anomalyMinCents: minCents, anomalyWindowHours } = settings;
  const reach = anomalyWindowHours * 2 * HOUR_MS;
  const times = variable.map((row) => row.bookedAt.getTime());
  const alerts = await tx.alert.findMany({ where: { userId, kind: "ANOMALY" } });
  const confirmed = alerts
    .filter((alert) => alert.acknowledgedAt !== null)
    .flatMap((alert) => alert.transactionIds);
  const expenses = await tx.transaction.findMany({
    where: {
      userId,
      type: "EXPENSE",
      recurringRuleId: null,
      id: { notIn: confirmed },
      bookedAt: {
        gte: new Date(Math.min(...times) - reach),
        lte: new Date(Math.max(...times) + reach),
      },
    },
    select: { id: true, amountCents: true, bookedAt: true },
  });

  const writtenIds = new Set(variable.map((row) => row.id));
  const windows = findAnomalyWindows(expenses, {
    count,
    minCents,
    windowHours: anomalyWindowHours,
  }).filter((window) => window.transactionIds.some((id) => writtenIds.has(id)));

  let open = alerts.filter((alert) => alert.acknowledgedAt === null);
  const changed: Alert[] = [];
  for (const window of windows) {
    const overlapping = open.filter((alert) =>
      alert.transactionIds.some((id) => window.transactionIds.includes(id)),
    );
    const known = new Set(overlapping.flatMap((alert) => alert.transactionIds));
    if (overlapping.length === 1 && window.transactionIds.every((id) => known.has(id))) continue;

    const members = await tx.transaction.findMany({
      where: { userId, id: { in: [...known, ...window.transactionIds] } },
      orderBy: { bookedAt: "asc" },
      select: { id: true, amountCents: true, bookedAt: true },
    });
    const from = members[0]!.bookedAt;
    const to = members.at(-1)!.bookedAt;
    const data = {
      month: monthOf(to),
      transactionIds: members.map((member) => member.id),
      payload: {
        count: members.length,
        totalCents: members.reduce((sum, member) => sum + member.amountCents, 0),
        from: berlinDay(from),
        to: berlinDay(to),
        minCents,
        spanHours: Math.max(
          anomalyWindowHours,
          Math.ceil((to.getTime() - from.getTime()) / HOUR_MS),
        ),
      } satisfies AnomalyPayload,
    };

    const [kept, ...merged] = overlapping;
    await tx.alert.deleteMany({ where: { id: { in: merged.map((alert) => alert.id) } } });
    const alert = kept
      ? await tx.alert.update({ where: { id: kept.id }, data })
      : await tx.alert.create({ data: { userId, kind: "ANOMALY", ...data } });
    open = [...open.filter((candidate) => !overlapping.includes(candidate)), alert];
    changed.push(alert);
  }
  return changed;
}

/**
 * Checks budgets and unusual spending after bookings were written. Returns new and extended alerts.
 * Past months stay quiet: there is nothing left to act on.
 */
export async function createAlerts(
  userId: string,
  written: WrittenTransaction[],
  now = currentTime(),
): Promise<AlertDto[]> {
  const currentMonth = monthOf(now);
  const rows = written.filter((row) => row.type === "EXPENSE" && row.month >= currentMonth);
  if (rows.length === 0) return [];

  const settings = await prisma.userSettings.findUniqueOrThrow({ where: { userId } });
  return prisma.$transaction(
    async (tx) => {
      // One at a time per user, so parallel bookings cannot create the same alert twice.
      await lockUser(tx, userId);
      const alerts: Alert[] = [];
      const pairs = new Map(rows.map((row) => [`${row.categoryId}|${row.month}`, row]));
      for (const { categoryId, month } of pairs.values()) {
        const alert = await budgetAlert(tx, userId, categoryId, month, settings, now);
        if (alert) alerts.push(alert);
      }
      alerts.push(...(await anomalyAlerts(tx, userId, rows, settings)));
      return toDtos(userId, alerts, tx);
    },
    { timeout: 20_000 },
  );
}
