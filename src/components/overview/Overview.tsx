"use client";

import { categoryColor } from "@/lib/palette";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LegendKey } from "@/components/charts/ChartFigure";
import { BurnChart } from "@/components/charts/BurnChart";
import { BulletBar, Ring, Sparkline } from "@/components/charts/small";
import { buttonClasses } from "@/components/ui/Button";
import { CategorySwatch, Money } from "@/components/ui/display";
import { ExportButton } from "@/components/export/ExportForm";
import { HelpTip } from "@/components/help/HelpTip";
import { Icon } from "@/components/ui/icons";
import { request, type Dashboard } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { addMonths, germanDay, germanMonth } from "@/lib/dates";
import { formatEUR, formatShortEUR } from "@/lib/money";
import { CountUp, useMarkIntroSeen } from "./motion";

const EASE = [0.2, 0.7, 0.2, 1] as const;

type Category = Dashboard["categories"][number];

const monthName = (month: string) => germanMonth(month).split(" ")[0]!;
const shortMonth = (month: string) => {
  const name = monthName(month);
  return name.length > 4 ? `${name.slice(0, 3)}.` : name;
};
/** Whole euros, as the mockup rounds the forecast: „2.236 €“. */
const roundEuro = (cents: number) => formatShortEUR(Math.round(cents / 100) * 100);

function percent(value: number): string {
  const text = Math.abs(value).toLocaleString("de-DE", { maximumFractionDigits: 1 });
  return value === 0 ? "±0 %" : `${value > 0 ? "+" : "−"}${text} %`;
}

/** Most important first: over budget, then warned, then by use; full fixed costs last. */
function byUrgency(categories: Category[]): Category[] {
  const rank = { OVER: 0, WARN: 1, OK: 2, FULL: 3 } as const;
  return categories
    .filter((category) => category.budgetCents > 0)
    .toSorted((a, b) => rank[a.status] - rank[b.status] || b.utilizationPct - a.utilizationPct);
}

const SECTION_TITLE = "text-[15px] font-bold tracking-[-0.01em]";
const TEXT_LINK = "text-[13.5px] font-medium text-ok underline-offset-4 hover:underline";

/** A cell of a board; the boards are rows of cells divided by 1-px lines, as in the mockup. */
function Cell({
  className,
  children,
  ...props
}: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn("min-w-0 bg-panel p-5 sm:p-6", className)} {...props}>
      {children}
    </section>
  );
}

function Board({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-wrap gap-px overflow-hidden rounded-panel border border-line bg-line",
        className,
      )}
    >
      {children}
    </div>
  );
}

function Rise({
  intro,
  delay = 0,
  children,
  className,
}: {
  intro: boolean;
  delay?: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={intro ? { opacity: 0, y: 10 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

// --- Header -------------------------------------------------------------------------------------

function Header({
  data,
  firstName,
  onMonth,
  canGoForward,
  busy,
}: {
  data: Dashboard;
  firstName: string;
  onMonth: (month: string) => void;
  canGoForward: boolean;
  busy: boolean;
}) {
  const stand = data.isCurrent
    ? `Stand ${Number(data.today.slice(8))}. ${monthName(data.month)}`
    : "ganzer Monat";
  const arrows = (
    <div className="flex rounded-control border border-line-strong">
      <button
        type="button"
        aria-label="Vorheriger Monat"
        onClick={() => onMonth(addMonths(data.month, -1))}
        className="inline-flex size-11 items-center justify-center rounded-l-control text-text-2 hover:bg-raised hover:text-text"
      >
        <Icon name="chevronLeft" />
      </button>
      <button
        type="button"
        aria-label="Nächster Monat"
        disabled={!canGoForward}
        onClick={() => onMonth(addMonths(data.month, 1))}
        className="inline-flex size-11 items-center justify-center rounded-r-control border-l border-line-strong text-text-2 hover:bg-raised hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Icon name="chevronRight" />
      </button>
    </div>
  );
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm text-text-2">
          Hallo {firstName}
          <span className="hidden md:inline">, {stand}</span>
        </p>
        <h1
          className="mt-1 text-[clamp(2rem,4vw,3.25rem)] leading-none"
          aria-live="polite"
          aria-busy={busy}
        >
          <span className="md:hidden">{monthName(data.month)}</span>
          <span className="hidden md:inline">{germanMonth(data.month)}</span>
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {arrows}
        <ExportButton className="max-md:hidden" />
        <Link href="/erfassen" className={cn(buttonClasses("primary"), "max-md:hidden")}>
          <Icon name="plus" size={16} strokeWidth={2.6} />
          Buchung erfassen
        </Link>
      </div>
    </header>
  );
}

// --- Alerts -------------------------------------------------------------------------------------

/** The first clause of a message in bold, as the mockup sets „Freizeit überschritten“. */
function AlertMessage({ message }: { message: string }) {
  const cut = message.search(/,| bei /);
  if (cut <= 0) return <span>{message}</span>;
  return (
    <span>
      <strong className="font-semibold text-text">{message.slice(0, cut)}</strong>
      {message.slice(cut)}
    </span>
  );
}

function Alerts({ alerts }: { alerts: Dashboard["alerts"] }) {
  if (alerts.length === 0) return null;
  return (
    <motion.section
      aria-label="Hinweise"
      // Rendered by the server and still when the page loads: it is often the largest text,
      // and growing it would push the page down (LCP and CLS, step 21).
      initial={false}
      animate={{ opacity: 1, height: "auto" }}
      transition={{ duration: 0.3, ease: EASE }}
      className="overflow-hidden"
    >
      <ul className="m-0 flex list-none flex-col gap-px overflow-hidden rounded-panel border border-line bg-line p-0">
        {alerts.map((alert) => {
          const over = alert.kind === "BUDGET_EXCEEDED";
          const href = alert.kind === "ANOMALY" ? "/buchungen" : "/budgets";
          return (
            <li key={alert.id} className="bg-panel">
              <Link
                href={href}
                className={cn(
                  "flex min-h-12 items-center gap-3 px-5 py-3 text-[14.5px] text-text-2 hover:bg-raised",
                  over && "bg-over-wash",
                )}
              >
                <Icon
                  name={over ? "over" : "warn"}
                  size={18}
                  strokeWidth={2.2}
                  className={over ? "text-over" : "text-warn"}
                />
                <span className="flex-1">
                  <AlertMessage message={alert.message.replace(/\.$/, "")} />
                </span>
                <span className="font-semibold text-text">Ansehen</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}

// --- Month course -------------------------------------------------------------------------------

function heroSentence(data: Dashboard) {
  const { remainingCents, budgetCents } = data.totals;
  if (budgetCents === 0) return null;
  if (remainingCents < 0)
    return { lead: "", cents: -remainingCents, tail: " über Budget.", over: true };
  return data.isCurrent
    ? { lead: "Noch ", cents: remainingCents, tail: " bis zum Budget.", over: false }
    : { lead: "", cents: remainingCents, tail: " unter dem Budget geblieben.", over: false };
}

function ForecastLine({ data }: { data: Dashboard }) {
  const { projectedEndCents } = data.burn;
  const budget = data.totals.budgetCents;
  if (!data.isCurrent || budget === 0 || Number(data.today.slice(8)) >= data.daysInMonth)
    return null;
  const difference = projectedEndCents - budget;
  return (
    <p className="mt-1.5 text-[14.5px] leading-normal text-text-2">
      Bei deinem üblichen Tempo landest du am {data.daysInMonth}. {monthName(data.month)} bei etwa{" "}
      <strong className="fig font-semibold text-text">{roundEuro(projectedEndCents)}</strong>, also{" "}
      <span className={cn("fig", difference > 0 && "font-semibold text-over")}>
        {roundEuro(Math.abs(difference))}
      </span>{" "}
      {difference > 0 ? "über" : "unter"} Budget.
    </p>
  );
}

function NoBudgetHint() {
  return (
    <p className="mt-2 text-[15px] text-text-2">
      Lege Budgets fest, um zu sehen, wie viel dir bleibt.{" "}
      <Link href="/budgets" className={TEXT_LINK}>
        Budgets festlegen
      </Link>
    </p>
  );
}

function MonthCourse({ data, intro }: { data: Dashboard; intro: boolean }) {
  const hero = heroSentence(data);
  return (
    <Cell aria-labelledby="burn-title" className="flex flex-[2.2_1_620px] flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[560px]">
          <h2 id="burn-title" className={SECTION_TITLE}>
            Monatsverlauf
          </h2>
          {hero ? (
            <p className="mt-2 text-[28px] leading-tight font-bold tracking-[-0.02em]">
              {hero.lead}
              <span className={cn("fig", hero.over && "text-over")}>
                <CountUp cents={hero.cents} intro={intro} />
              </span>
              {hero.tail}
            </p>
          ) : (
            <NoBudgetHint />
          )}
          <ForecastLine data={data} />
        </div>
        <ul
          aria-label="Legende"
          className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px] text-text-2"
        >
          <li>
            <LegendKey color="var(--data)">Ausgegeben</LegendKey>
          </li>
          <li>
            <LegendKey color="var(--forecast)" kind="dashed">
              Prognose
            </LegendKey>
          </li>
          <li>
            <LegendKey color="var(--muted)" kind="dashed">
              Plan-Tempo
            </LegendKey>
            <HelpTip term="planTempo" className="ml-1.5" />
          </li>
          <li>
            <LegendKey color="var(--budget)">
              Budget <span className="fig">{roundEuro(data.totals.budgetCents)}</span>
            </LegendKey>
          </li>
        </ul>
      </div>
      <BurnChart
        month={data.month}
        daysInMonth={data.daysInMonth}
        cumulative={data.burn.cumulative}
        budgetCents={data.totals.budgetCents}
        planStartCents={data.burn.planStartCents}
        projectedEndCents={data.burn.projectedEndCents}
        isCurrent={data.isCurrent}
        showLegend={false}
        animate={intro}
      />
    </Cell>
  );
}

// --- Key figures --------------------------------------------------------------------------------

function KeyFigures({ data, intro }: { data: Dashboard; intro: boolean }) {
  const previous = shortMonth(addMonths(data.month, -1));
  const balance = data.totals.incomeCents - data.totals.expenseCents;
  const figures = [
    {
      label: "Einnahmen",
      cents: data.totals.incomeCents,
      delta: data.deltas.incomePct,
      values: data.sparklines.income,
      color: "var(--data-2)",
      foot: `Bisher im ${monthName(data.month)}`,
    },
    {
      label: "Ausgaben",
      cents: data.totals.expenseCents,
      delta: data.deltas.expensePct,
      values: data.sparklines.expense,
      color: "var(--data)",
      foot: data.isCurrent
        ? `Stand ${Number(data.today.slice(8))}. ${monthName(data.month)}`
        : `Im ${monthName(data.month)}`,
    },
    {
      label: "Saldo",
      cents: balance,
      delta: data.deltas.balancePct,
      values: data.sparklines.balance,
      color: "var(--forecast)",
      foot: "Einnahmen minus Ausgaben",
      signed: true,
    },
  ];
  return (
    <section
      aria-label="Kennzahlen"
      className="flex min-w-0 flex-[1_1_300px] flex-col gap-px bg-line"
    >
      {figures.map((figure, index) => (
        <div key={figure.label} className="flex flex-1 flex-col gap-1.5 bg-panel px-6 py-5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm text-text-2">{figure.label}</span>
            <span className="fig text-[12.5px] text-muted">
              {figure.delta === null
                ? "kein Vormonat"
                : `${percent(figure.delta)} ggü. ${previous}`}
            </span>
          </div>
          <Money cents={figure.cents} signed={figure.signed} className="text-[30px] font-medium" />
          <motion.div
            initial={intro ? { clipPath: "inset(0 100% 0 0)" } : false}
            animate={{ clipPath: "inset(0 0% 0 0)" }}
            transition={{ duration: 1.1, delay: 0.25 + index * 0.1, ease: [0.45, 0, 0.2, 1] }}
          >
            <Sparkline
              values={figure.values}
              color={figure.color}
              label={`${figure.label} der letzten 12 Monate`}
            />
          </motion.div>
          <span className="text-xs text-muted">{figure.foot}</span>
        </div>
      ))}
    </section>
  );
}

// --- Where the money goes and budgets -----------------------------------------------------------

function SpendingMix({ data, intro }: { data: Dashboard; intro: boolean }) {
  const spending = data.categories.filter((category) => category.spentCents > 0);
  return (
    <Cell aria-labelledby="mix-title" className="flex flex-[1_1_320px] flex-col gap-5">
      <h2 id="mix-title" className={SECTION_TITLE}>
        Wohin das Geld geht
      </h2>
      <Ring
        size={176}
        animate={intro}
        label={`Ausgaben im ${monthName(data.month)} nach Kategorie: ${spending
          .map((category) => `${category.name} ${category.sharePct} Prozent`)
          .join(", ")}`}
        data={spending.map((category) => ({
          label: category.name,
          value: category.spentCents,
          color: category.color,
        }))}
        center={
          <>
            <span className="fig text-[22px] font-medium">
              {roundEuro(data.totals.expenseCents)}
            </span>
            <span className="text-[12.5px] text-muted">ausgegeben</span>
          </>
        }
      />
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13.5px]">
        {spending.map((category) => (
          <li key={category.id} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CategorySwatch color={category.color} />
              {category.name}
            </span>
            <span className="fig text-text-2">{category.sharePct} %</span>
          </li>
        ))}
      </ul>
    </Cell>
  );
}

const STATUS_WORD = {
  OK: "im Rahmen",
  WARN: "Warnschwelle erreicht",
  FULL: "ausgeschöpft",
  OVER: "überschritten",
} as const;

function BudgetBars({ data, intro }: { data: Dashboard; intro: boolean }) {
  const budgeted = data.categories.filter(
    (category) => category.budgetCents > 0 || category.spentCents > 0,
  );
  return (
    <Cell aria-labelledby="budget-title" className="flex flex-[2_1_560px] flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="budget-title" className={SECTION_TITLE}>
          Budgets nach Kategorie
        </h2>
        <div className="flex items-center gap-3.5 text-[12.5px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-budget" />
            Budget
          </span>
          <Link href="/budgets" className={TEXT_LINK}>
            Budgets verwalten
          </Link>
        </div>
      </div>
      {budgeted.length === 0 ? (
        <NoBudgetHint />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
          {budgeted.map((category, index) => {
            const over = category.status === "OVER";
            return (
              <li
                key={category.id}
                className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_auto] items-center gap-4 text-[14px] max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-y-1.5"
              >
                <span className="flex min-w-0 items-center gap-2 font-medium">
                  <CategorySwatch color={category.color} />
                  <span className="truncate">{category.name}</span>
                </span>
                <BulletBar
                  spentCents={category.spentCents}
                  budgetCents={category.budgetCents}
                  label={`${category.name}: ${category.utilizationPct} Prozent des Budgets, ${STATUS_WORD[category.status]}`}
                  animate={intro}
                  delay={0.45 + Math.min(index, 6) * 0.05}
                  className="max-sm:order-3 max-sm:col-span-2"
                />
                <span className="fig text-right text-[13.5px] whitespace-nowrap">
                  {category.status === "WARN" && (
                    <Icon
                      name="warn"
                      size={13}
                      strokeWidth={2.2}
                      aria-hidden="true"
                      className="mr-1 inline-block align-[-1px] text-warn"
                    />
                  )}
                  <span className={cn(over ? "font-bold text-over" : "text-text")}>
                    {formatEUR(category.spentCents)}
                  </span>
                  <span className="text-muted"> / {roundEuro(category.budgetCents)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Cell>
  );
}

// --- Recent bookings and goal -------------------------------------------------------------------

function RecentBookings({ data }: { data: Dashboard }) {
  return (
    <Cell aria-labelledby="recent-title" className="flex flex-[2_1_560px] flex-col gap-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="recent-title" className={SECTION_TITLE}>
          Letzte Buchungen
        </h2>
        <Link href="/buchungen" className={TEXT_LINK}>
          Alle Buchungen
        </Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-[14px]">
          <thead>
            <tr className="text-[12.5px] text-muted">
              <th scope="col" className="py-2 pr-3 font-medium">
                Datum
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Beschreibung
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Kategorie
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Betrag
              </th>
            </tr>
          </thead>
          <tbody>
            {data.recent.map((booking) => (
              <tr key={booking.id} className="border-t border-line">
                <td className="fig py-3 pr-3 text-muted">{germanDay(booking.date).slice(0, 6)}</td>
                <td className="py-3 pr-3 font-medium">{booking.description}</td>
                <td className="py-3 pr-3 text-text-2">
                  <span className="inline-flex items-center gap-2">
                    <CategorySwatch color={booking.category.color} />
                    {booking.category.name}
                  </span>
                </td>
                <td
                  className={cn(
                    "fig py-3 text-right font-semibold",
                    booking.type === "INCOME" ? "text-data-2" : "text-text",
                  )}
                >
                  {booking.type === "INCOME" ? "+" : "−"}
                  {formatEUR(booking.amountCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Cell>
  );
}

function GoalRing({
  goal,
  intro,
  size,
}: {
  goal: NonNullable<Dashboard["goal"]>;
  intro: boolean;
  size: number;
}) {
  const pct =
    goal.targetCents > 0
      ? Math.min(100, Math.round((goal.currentCents / goal.targetCents) * 100))
      : 0;
  return (
    <motion.div
      role="img"
      aria-label={`${pct} Prozent von ${roundEuro(goal.targetCents)} erreicht`}
      className="relative shrink-0 rounded-full"
      style={{
        width: size,
        height: size,
        background: `conic-gradient(var(--data) ${pct * 3.6}deg, var(--raised) 0)`,
      }}
      initial={intro ? { rotate: -120, scale: 0.8, opacity: 0 } : false}
      animate={{ rotate: 0, scale: 1, opacity: 1 }}
      transition={{ duration: 0.9, delay: 0.3, ease: EASE }}
    >
      <span
        className={cn(
          "fig absolute grid place-items-center rounded-full bg-panel font-medium",
          size < 70 ? "inset-[6px] text-[11px]" : "inset-[9px] text-[15px]",
        )}
      >
        {pct} %
      </span>
    </motion.div>
  );
}

function SavingsGoal({ data, intro }: { data: Dashboard; intro: boolean }) {
  const goal = data.goal;
  if (!goal) {
    return (
      <Cell aria-labelledby="goal-title" className="flex flex-[1_1_300px] flex-col gap-3">
        <h2 id="goal-title" className={SECTION_TITLE}>
          Sparziel
        </h2>
        <p className="text-[15px] text-text-2">
          Noch kein Sparziel. Was am Monatsende übrig bleibt, kann automatisch dorthin fließen.
        </p>
        <Link href="/sparziele" className={cn(buttonClasses("secondary"), "self-start")}>
          Sparziel anlegen
        </Link>
      </Cell>
    );
  }
  const late =
    goal.projectedReachMonth !== null && goal.projectedReachMonth > goal.targetDate.slice(0, 7);
  return (
    <Cell aria-labelledby="goal-title" className="flex flex-[1_1_300px] flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="goal-title" className={SECTION_TITLE}>
          Sparziel {goal.name}
        </h2>
        <Link href="/sparziele" className={TEXT_LINK}>
          Alle Ziele
        </Link>
      </div>
      <div className="flex items-center gap-5">
        <GoalRing goal={goal} intro={intro} size={84} />
        <div className="flex flex-col gap-1">
          <span className="fig text-2xl font-medium">{roundEuro(goal.currentCents)}</span>
          <span className="text-sm text-text-2">
            von <span className="fig">{roundEuro(goal.targetCents)}</span> bis{" "}
            {germanDay(goal.targetDate)}
          </span>
        </div>
      </div>
      <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-t border-line pt-4 text-[14px]">
        <dt className="flex items-center gap-1.5 whitespace-nowrap text-text-2">
          Letzter Übertrag <HelpTip term="uebertrag" />
        </dt>
        <dd className="fig m-0 text-right">+{formatEUR(goal.lastTransferCents)}</dd>
        <dt className="text-text-2">Voraussichtlich erreicht</dt>
        <dd className={cn("m-0 text-right", late ? "font-semibold text-over" : "text-text")}>
          {goal.projectedReachMonth
            ? `${shortMonth(goal.projectedReachMonth)} ${goal.projectedReachMonth.slice(0, 4)}`
            : "nicht in den nächsten 12 Monaten"}
        </dd>
      </dl>
    </Cell>
  );
}

// --- Empty month --------------------------------------------------------------------------------

function EmptyMonth({ data }: { data: Dashboard }) {
  return (
    <section className="grid place-items-start gap-4 rounded-panel border border-line bg-panel p-8">
      <h2 className="text-2xl">Noch keine Buchungen in diesem Monat.</h2>
      <p className="max-w-[52ch] text-text-2">
        Sobald du Einnahmen und Ausgaben erfasst, siehst du hier, wie viel dir bis zum Monatsende
        bleibt.
      </p>
      <Link href="/erfassen" className={buttonClasses("primary", "lg")}>
        <Icon name="plus" size={16} strokeWidth={2.6} />
        Erste Buchung erfassen
      </Link>
      {data.totals.budgetCents === 0 && <NoBudgetHint />}
    </section>
  );
}

// --- Phone --------------------------------------------------------------------------------------

/** Under 768 px, as in M_Uebersicht.dc.html. */
function PhoneOverview({ data, intro }: { data: Dashboard; intro: boolean }) {
  const hero = heroSentence(data);
  const difference = data.burn.projectedEndCents - data.totals.budgetCents;
  const showForecast =
    data.isCurrent && data.totals.budgetCents > 0 && Number(data.today.slice(8)) < data.daysInMonth;
  const exceeded = data.categories.find((category) => category.status === "OVER");
  return (
    <div className="flex flex-col gap-4 md:hidden">
      <section
        aria-labelledby="m-burn"
        className="flex flex-col gap-1 rounded-panel border border-line bg-panel p-5"
      >
        <h2 id="m-burn" className="text-[13px] font-medium text-text-2">
          {hero?.over
            ? "Über dem Budget"
            : data.isCurrent
              ? "Noch bis zum Budget"
              : "Unter dem Budget geblieben"}
        </h2>
        {hero ? (
          <span
            className={cn("fig text-[40px] leading-none font-medium", hero.over && "text-over")}
          >
            <CountUp cents={hero.cents} intro={intro} />
          </span>
        ) : (
          <NoBudgetHint />
        )}
        {showForecast && (
          <span className="text-[13px] text-text-2">
            Prognose zum Monatsende:{" "}
            <strong className={cn("fig", difference > 0 ? "text-over" : "text-text")}>
              {roundEuro(Math.abs(difference))} {difference > 0 ? "über" : "unter"} Budget
            </strong>
          </span>
        )}
        <BurnChart
          compact
          month={data.month}
          daysInMonth={data.daysInMonth}
          cumulative={data.burn.cumulative}
          budgetCents={data.totals.budgetCents}
          planStartCents={data.burn.planStartCents}
          projectedEndCents={data.burn.projectedEndCents}
          isCurrent={data.isCurrent}
          showLegend={false}
          animate={intro}
          className="mt-2"
        />
      </section>

      {exceeded && (
        <Link
          href="/budgets"
          className="flex min-h-14 items-center gap-3 rounded-panel border border-over/40 bg-over-wash px-4 text-[14.5px]"
        >
          <Icon name="over" size={18} strokeWidth={2.2} className="text-over" />
          <span className="flex-1">
            <strong className="font-semibold">{exceeded.name}</strong>{" "}
            <span className="fig">{formatEUR(exceeded.spentCents - exceeded.budgetCents)}</span>{" "}
            über Budget
          </span>
          <Icon name="chevronRight" size={18} className="text-text-2" />
        </Link>
      )}

      <section
        aria-labelledby="m-cat"
        className="flex flex-col gap-4 rounded-panel border border-line bg-panel p-5"
      >
        <div className="flex items-baseline justify-between">
          <h2 id="m-cat" className={SECTION_TITLE}>
            Kategorien
          </h2>
          <Link href="/budgets" className={TEXT_LINK}>
            Alle
          </Link>
        </div>
        {byUrgency(data.categories)
          .slice(0, 4)
          .map((category, index) => {
            const rest = category.budgetCents - category.spentCents;
            return (
              <div key={category.id} className="flex flex-col gap-1.5">
                <div className="flex justify-between text-sm">
                  <span className="flex items-center gap-2 font-medium">
                    <CategorySwatch color={category.color} />
                    {category.name}
                  </span>
                  <span className={cn("fig text-[13px]", rest < 0 ? "text-over" : "text-text-2")}>
                    {rest < 0 ? `${formatEUR(-rest)} über` : `${formatEUR(rest)} übrig`}
                  </span>
                </div>
                <BulletBar
                  thin
                  spentCents={category.spentCents}
                  budgetCents={category.budgetCents}
                  label={`${category.name}: ${category.utilizationPct} Prozent des Budgets`}
                  animate={intro}
                  delay={0.45 + Math.min(index, 6) * 0.05}
                />
              </div>
            );
          })}
      </section>

      {data.goal && (
        <section
          aria-labelledby="m-goal"
          className="flex items-center gap-4 rounded-panel border border-line bg-panel p-4"
        >
          <GoalRing goal={data.goal} intro={intro} size={56} />
          <div className="min-w-0 flex-1">
            <h2 id="m-goal" className="text-[15px] font-semibold tracking-normal">
              {data.goal.name}
            </h2>
            <div className="fig text-[13px] text-text-2">
              {roundEuro(data.goal.currentCents)} von {roundEuro(data.goal.targetCents)}
            </div>
          </div>
          <Link
            href="/sparziele"
            aria-label="Sparziel öffnen"
            className="inline-flex size-11 items-center justify-center rounded-control text-text-2 hover:bg-raised"
          >
            <Icon name="chevronRight" />
          </Link>
        </section>
      )}

      <section
        aria-labelledby="m-recent"
        className="rounded-panel border border-line bg-panel px-5 pt-4 pb-1"
      >
        <div className="mb-1.5 flex items-baseline justify-between">
          <h2 id="m-recent" className={SECTION_TITLE}>
            Letzte Buchungen
          </h2>
          <Link href="/buchungen" className={TEXT_LINK}>
            Alle
          </Link>
        </div>
        {data.recent.slice(0, 3).map((booking) => (
          <div key={booking.id} className="flex min-h-14 items-center gap-3 border-t border-line">
            <span
              aria-hidden="true"
              className="my-2.5 w-1 self-stretch rounded-full"
              style={{ background: categoryColor(booking.category.color) }}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14.5px] font-medium">{booking.description}</div>
              <div className="text-[12.5px] text-muted">
                {booking.category.name}, {germanDay(booking.date).slice(0, 6)}
              </div>
            </div>
            <span
              className={cn(
                "fig text-[14.5px] font-semibold",
                booking.type === "INCOME" && "text-data-2",
              )}
            >
              {booking.type === "INCOME" ? "+" : "−"}
              {formatEUR(booking.amountCents)}
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}

// --- Page ---------------------------------------------------------------------------------------

export function Overview({
  initial,
  currentMonth,
  firstName,
  intro,
}: {
  initial: Dashboard;
  currentMonth: string;
  firstName: string;
  /** First visit in this session: play the loading sequence. */
  intro: boolean;
}) {
  const router = useRouter();
  const [month, setMonth] = useState(initial.month);
  useMarkIntroSeen("uebersicht");

  const query = useQuery({
    queryKey: ["dashboard", month],
    queryFn: ({ signal }) => request<Dashboard>("/api/dashboard", { query: { month }, signal }),
    initialData: month === initial.month ? initial : undefined,
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  // The sequence belongs to the first load only; a month switch glides instead.
  const play = intro && month === initial.month;

  const onMonth = (next: string) => {
    setMonth(next);
    router.replace(`/uebersicht?monat=${next}`, { scroll: false });
  };

  if (!data) return <OverviewSkeleton />;

  const empty =
    data.recent.length === 0 && data.totals.expenseCents === 0 && data.totals.incomeCents === 0;

  return (
    <div
      className={cn(
        "mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-6 sm:px-8 md:py-7",
        query.isPlaceholderData && "opacity-70 transition-opacity",
      )}
    >
      <Rise intro={play}>
        <Header
          data={data}
          firstName={firstName}
          onMonth={onMonth}
          canGoForward={month < currentMonth}
          busy={query.isFetching}
        />
      </Rise>
      {query.isError && (
        <p
          role="alert"
          className="rounded-cell border border-error/40 bg-over-wash px-4 py-3 text-sm"
        >
          Die Übersicht konnte nicht geladen werden. Bitte versuche es gleich noch einmal.
        </p>
      )}
      {empty ? (
        <EmptyMonth data={data} />
      ) : (
        <>
          {/* On every width: the phone mockup has no warnings, but they must not get lost there. */}
          <Alerts alerts={data.alerts} />
          <PhoneOverview data={data} intro={play} />
          <div className="hidden flex-col gap-5 md:flex">
            <Board>
              <MonthCourse data={data} intro={play} />
              <KeyFigures data={data} intro={play} />
            </Board>
            <Board>
              <SpendingMix data={data} intro={play} />
              <BudgetBars data={data} intro={play} />
            </Board>
            <Board>
              <RecentBookings data={data} />
              <SavingsGoal data={data} intro={play} />
            </Board>
          </div>
        </>
      )}
    </div>
  );
}

/** While loading: surfaces in the shape of the content, no spinner over the page. */
export function OverviewSkeleton() {
  const block = "animate-pulse rounded-panel bg-raised/60 motion-reduce:animate-none";
  return (
    <div
      aria-busy="true"
      aria-label="Übersicht wird geladen"
      className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-6 sm:px-8 md:py-7"
    >
      <div className="h-[72px] w-64 rounded-cell bg-raised/60" />
      <div className="flex flex-wrap gap-5">
        <div className={cn(block, "h-[420px] flex-[2.2_1_620px]")} />
        <div className={cn(block, "h-[420px] flex-[1_1_300px]")} />
      </div>
      <div className="flex flex-wrap gap-5">
        <div className={cn(block, "h-[360px] flex-[1_1_320px]")} />
        <div className={cn(block, "h-[360px] flex-[2_1_560px]")} />
      </div>
    </div>
  );
}
