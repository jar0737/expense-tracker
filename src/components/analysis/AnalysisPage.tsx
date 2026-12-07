"use client";

import { HelpTip } from "@/components/help/HelpTip";
import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ChartFigure, LegendKey } from "@/components/charts/ChartFigure";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { HeatGrid } from "@/components/charts/small";
import { Segmented } from "@/components/ui/controls";
import { CategorySwatch } from "@/components/ui/display";
import { Select } from "@/components/ui/Field";
import {
  messageOf,
  request,
  type CategoryChange,
  type DailyVariable,
  type MonthSeries,
  type WeekdayAverages,
} from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { addMonths, daysInMonth, germanMonth, weekdayIndex } from "@/lib/dates";
import { formatEUR, formatShortEUR } from "@/lib/money";
import { weekdaySentence } from "./sentences";

const PERIODS = ["3", "6", "12", "24"] as const;
type Period = (typeof PERIODS)[number];
const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

const monthName = (month: string) => germanMonth(month).split(" ")[0]!;

function Panel({
  title,
  sub,
  children,
  className,
  id,
}: {
  title: string;
  sub?: ReactNode;
  children: ReactNode;
  className?: string;
  id: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "grid min-w-0 content-start gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6",
        className,
      )}
    >
      <div>
        <h2 id={id} className="text-[15px] font-bold tracking-[-0.01em]">
          {title}
        </h2>
        {sub && <p className="text-[13.5px] text-text-2">{sub}</p>}
      </div>
      {children}
    </section>
  );
}

function KeyFigure({ label, value, note }: { label: string; value: string; note: ReactNode }) {
  return (
    <div className="grid content-start gap-1 rounded-panel border border-line bg-panel p-5">
      <span className="text-[13px] text-text-2">{label}</span>
      <span className="fig text-[24px] font-semibold leading-tight">{value}</span>
      <span className="text-[12.5px] text-muted">{note}</span>
    </div>
  );
}

/** The days of a month as weeks from Monday to Sunday; days outside the month are null. */
function calendarRows(month: string, days: number[]) {
  const offset = weekdayIndex(month, 1);
  const cells: (number | null)[] = [...Array<null>(offset).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const rows = [];
  for (let start = 0; start < cells.length; start += 7) {
    const first = Math.max(1, start - offset + 1);
    const last = Math.min(daysInMonth(month), start - offset + 7);
    rows.push({ label: `${first}.–${last}.`, values: cells.slice(start, start + 7) });
  }
  return rows;
}

function DayCalendar({ month }: { month: string }) {
  const daily = useQuery({
    queryKey: ["analytics", "daily", month],
    queryFn: () => request<DailyVariable>("/api/analytics/daily", { query: { month } }),
  });
  if (!daily.data)
    return (
      <div className="h-64 animate-pulse rounded-control bg-raised/50 motion-reduce:animate-none" />
    );
  return (
    <HeatGrid
      columns={WEEKDAYS}
      rows={calendarRows(month, daily.data.days)}
      label={`Kalender der täglichen Ausgaben ohne Fixkosten im ${germanMonth(month)}, zusammen ${formatEUR(daily.data.totalCents)}`}
      format={(value) => (value === 0 ? "0 €" : formatShortEUR(Math.round(value / 100) * 100))}
      max={8000}
      columnWidth="minmax(2.5rem, 1fr)"
    />
  );
}

function Weekdays({ month }: { month: string }) {
  const weekdays = useQuery({
    queryKey: ["analytics", "weekdays", month],
    queryFn: () => request<WeekdayAverages>("/api/analytics/weekdays", { query: { month } }),
  });
  if (!weekdays.data)
    return (
      <div className="h-56 animate-pulse rounded-control bg-raised/50 motion-reduce:animate-none" />
    );
  const rows = weekdays.data.weekdays;
  const top = Math.max(1, ...rows.map((row) => row.averageCents));
  return (
    <>
      <ChartFigure
        table={{
          caption: `Durchschnittliche Ausgaben je Wochentag im ${germanMonth(month)}`,
          columns: ["Wochentag", "Durchschnitt", "Tage"],
          rows: rows.map((row) => [row.weekday, formatEUR(row.averageCents), String(row.dayCount)]),
        }}
      >
        <div
          role="img"
          aria-label={`Durchschnitt nach Wochentag: ${rows.map((row) => `${row.weekday} ${formatEUR(row.averageCents)}`).join(", ")}`}
          className="grid gap-2"
        >
          {rows.map((row) => (
            <div
              key={row.weekday}
              aria-hidden="true"
              className="grid grid-cols-[2rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-[13px]"
            >
              <span className="text-text-2">{row.weekday}</span>
              <div className="h-3 overflow-hidden rounded-full bg-raised">
                <div
                  className={cn(
                    "h-full rounded-full transition-[width] duration-500",
                    row.weekday === "Sa" || row.weekday === "So" ? "bg-data-2" : "bg-data",
                  )}
                  style={{ width: `${(row.averageCents / top) * 100}%` }}
                />
              </div>
              <span className="fig text-right">
                {formatShortEUR(Math.round(row.averageCents / 100) * 100)}
              </span>
            </div>
          ))}
        </div>
      </ChartFigure>
      <p className="text-[14px] text-text-2">{weekdaySentence(rows)}</p>
    </>
  );
}

function CategoryChanges({ month }: { month: string }) {
  const change = useQuery({
    queryKey: ["analytics", "category-change", month],
    queryFn: () => request<CategoryChange>("/api/analytics/category-change", { query: { month } }),
  });
  if (!change.data)
    return (
      <div className="h-56 animate-pulse rounded-control bg-raised/50 motion-reduce:animate-none" />
    );
  const rows = change.data.categories;
  const top = Math.max(1, ...rows.map((row) => Math.abs(row.currentCents - row.previousCents)));
  const text = (row: (typeof rows)[number]) => {
    const delta = row.currentCents - row.previousCents;
    if (row.changePct === null) return row.currentCents > 0 ? "neu" : "–";
    return `${delta >= 0 ? "+" : "−"}${formatShortEUR(Math.abs(Math.round(delta / 100) * 100))} (${row.changePct >= 0 ? "+" : "−"}${Math.abs(row.changePct)} %)`;
  };
  const amountOnly = (row: (typeof rows)[number]) => text(row).replace(/ \(.*\)$/, "");
  const pctOnly = (row: (typeof rows)[number]) => /( \(.*\))$/.exec(text(row))?.[1] ?? "";
  return (
    <ChartFigure
      legend={
        <>
          <LegendKey color="var(--data-2)" kind="block">
            weniger ausgegeben
          </LegendKey>
          <LegendKey color="var(--over)" kind="block">
            mehr ausgegeben
          </LegendKey>
        </>
      }
      table={{
        caption: `Ausgaben je Kategorie, ${germanMonth(change.data.month)} im Vergleich zu ${germanMonth(change.data.previousMonth)}`,
        columns: [
          "Kategorie",
          monthName(change.data.previousMonth),
          monthName(change.data.month),
          "Veränderung",
        ],
        rows: rows.map((row) => [
          row.name,
          formatEUR(row.previousCents),
          formatEUR(row.currentCents),
          text(row),
        ]),
      }}
    >
      <div
        role="img"
        aria-label={`Veränderung nach Kategorie: ${rows.map((row) => `${row.name} ${text(row)}`).join(", ")}`}
        className="grid gap-2.5"
      >
        {rows.map((row) => {
          const delta = row.currentCents - row.previousCents;
          const width = `${(Math.abs(delta) / top) * 100}%`;
          return (
            <div
              key={row.id}
              aria-hidden="true"
              className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_minmax(0,7.5rem)] items-center gap-3 text-[13px] max-sm:grid-cols-[minmax(0,6rem)_minmax(0,1fr)_minmax(0,5.5rem)]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <CategorySwatch color={row.color} />
                <span className="truncate">{row.name}</span>
              </span>
              <div className="grid grid-cols-2 gap-0.5">
                <div className="flex h-3 justify-end rounded-l-full bg-raised/60">
                  {delta < 0 && (
                    <div className="h-full rounded-l-full bg-data-2" style={{ width }} />
                  )}
                </div>
                <div className="flex h-3 rounded-r-full bg-raised/60">
                  {delta > 0 && <div className="h-full rounded-r-full bg-over" style={{ width }} />}
                </div>
              </div>
              <span className="fig text-right whitespace-nowrap text-text-2">
                {amountOnly(row)}
                {/* The percentage is left out on the phone; the table has it. */}
                <span className="max-sm:hidden">{pctOnly(row)}</span>
              </span>
            </div>
          );
        })}
      </div>
    </ChartFigure>
  );
}

export function AnalysisPage({ currentMonth }: { currentMonth: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requested = params.get("zeitraum");
  const period: Period = PERIODS.includes(requested as Period) ? (requested as Period) : "6";
  const lastClosed = addMonths(currentMonth, -1);
  const [detailMonth, setDetailMonth] = useState(lastClosed);

  const series = useQuery({
    queryKey: ["analytics", "months", period],
    queryFn: () => request<MonthSeries>("/api/analytics/months", { query: { count: period } }),
    placeholderData: (previous) => previous,
  });

  const data = series.data;
  const firstWithData = data?.months.findIndex((month) => month.hasData) ?? -1;
  const shown = data ? data.months.slice(Math.max(0, firstWithData)) : [];
  const closed = shown.filter((month) => !month.isCurrent);
  const previous = closed.at(-1);
  const beforePrevious = closed.at(-2);
  const budget = data?.months.at(-1)?.budgetCents ?? null;
  const rangeLabel =
    shown.length > 0
      ? `${germanMonth(shown[0]!.month)} bis ${germanMonth(shown.at(-1)!.month)}`
      : " ";

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-6 sm:px-8 md:py-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-text-2">{rangeLabel}</p>
          <h1 className="mt-1 text-[clamp(2rem,4vw,3.25rem)] leading-none">Auswertung</h1>
        </div>
        <Segmented
          label="Zeitraum"
          className="max-sm:w-full max-sm:[&_button]:flex-1 max-sm:[&_button]:px-2"
          value={period}
          onChange={(value) => router.replace(`${pathname}?zeitraum=${value}`, { scroll: false })}
          options={PERIODS.map((value) => ({ value, label: `${value} Monate` }))}
        />
      </header>

      {series.isError && (
        <p role="alert" className="text-error">
          {messageOf(series.error)}
        </p>
      )}

      {data && data.availableCount < data.requestedCount && shown.length > 0 && (
        <p
          role="status"
          className="rounded-control border border-line-strong bg-panel px-4 py-3 text-[14px] text-text-2"
        >
          Für {data.requestedCount} Monate fehlen noch Daten. Angezeigt werden alle Monate seit
          Beginn der Erfassung im {germanMonth(shown[0]!.month)}.
        </p>
      )}

      {data && (
        <section aria-label="Kennzahlen" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KeyFigure
            label={previous ? monthName(previous.month) : "Vormonat"}
            value={previous ? formatEUR(previous.expenseCents) : "–"}
            note={
              previous && beforePrevious
                ? `${previous.expenseCents - beforePrevious.expenseCents >= 0 ? "+" : "−"}${formatEUR(Math.abs(previous.expenseCents - beforePrevious.expenseCents))} ggü. ${monthName(beforePrevious.month)}`
                : "noch kein Vergleich"
            }
          />
          <KeyFigure
            label="Durchschnitt pro Monat"
            value={formatEUR(data.averageExpenseCents)}
            note="abgeschlossene Monate"
          />
          <KeyFigure
            label="Teuerster Monat"
            value={
              data.highestExpenseMonth ? formatEUR(data.highestExpenseMonth.expenseCents) : "–"
            }
            note={
              data.highestExpenseMonth
                ? germanMonth(data.highestExpenseMonth.month)
                : "noch keine Daten"
            }
          />
          <KeyFigure
            label="Ins Sparziel übertragen"
            value={formatEUR(data.rolloverTotalCents)}
            note="ungenutztes Budget im Zeitraum"
          />
        </section>
      )}

      <Panel
        id="months-title"
        title="Ausgaben pro Monat"
        sub={
          budget
            ? `Budget ${formatShortEUR(budget)} pro Monat; der laufende Monat ist hell gezeichnet.`
            : undefined
        }
      >
        {data ? (
          <ColumnChart
            height={240}
            budget={budget}
            label={`Säulendiagramm der monatlichen Ausgaben: ${shown.map((month) => `${germanMonth(month.month)} ${formatEUR(month.expenseCents)}`).join(", ")}`}
            data={shown.map((month) => ({
              label:
                shown.length > 12
                  ? monthName(month.month).slice(0, 1)
                  : monthName(month.month).slice(0, 3),
              title: `${germanMonth(month.month)}${month.isCurrent ? " (laufend)" : ""}`,
              value: month.expenseCents,
              forecast: month.isCurrent,
              empty: !month.hasData,
            }))}
          />
        ) : (
          <div className="h-64 animate-pulse rounded-control bg-raised/50 motion-reduce:animate-none" />
        )}
      </Panel>

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="detail-month" className="text-sm font-medium text-text-2">
          Monat für die Details
        </label>
        <Select
          id="detail-month"
          className="w-auto min-w-48"
          value={detailMonth}
          onChange={(event) => setDetailMonth(event.target.value)}
        >
          {(closed.length > 0 ? closed : [{ month: lastClosed }]).toReversed().map((month) => (
            <option key={month.month} value={month.month}>
              {germanMonth(month.month)}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel
          id="calendar-title"
          title={`Ausgaben pro Tag im ${monthName(detailMonth)}`}
          sub={
            <span className="inline-flex items-center gap-1.5">
              ohne Fixkosten, je heller desto mehr <HelpTip term="fixkosten" />
            </span>
          }
        >
          <DayCalendar month={detailMonth} />
        </Panel>
        <Panel
          id="weekdays-title"
          title="Durchschnitt nach Wochentag"
          sub={`${monthName(detailMonth)}, ohne Fixkosten`}
        >
          <Weekdays month={detailMonth} />
        </Panel>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel
          id="change-title"
          title="Veränderung nach Kategorie"
          sub={`${monthName(detailMonth)} im Vergleich zu ${monthName(addMonths(detailMonth, -1))}`}
        >
          <CategoryChanges month={detailMonth} />
        </Panel>
        <Panel id="details-title" title="Monate im Detail">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-left text-[13.5px]">
              <caption className="sr-only">
                Einnahmen, Ausgaben, Saldo und Übertrag je Monat
              </caption>
              <thead>
                <tr className="text-[12.5px] text-muted">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Monat
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Einnahmen
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Ausgaben
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Saldo
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Übertrag
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.toReversed().map((month) => (
                  <tr key={month.month} className="border-t border-line">
                    <th scope="row" className="py-2 pr-3 font-medium">
                      {germanMonth(month.month)}
                    </th>
                    <td className="fig py-2 pr-3 text-right">{formatEUR(month.incomeCents)}</td>
                    <td
                      className={cn(
                        "fig py-2 pr-3 text-right",
                        month.budgetCents > 0 &&
                          month.expenseCents > month.budgetCents &&
                          "text-over",
                      )}
                    >
                      {formatEUR(month.expenseCents)}
                    </td>
                    <td className="fig py-2 pr-3 text-right">
                      {month.balanceCents >= 0 ? "+" : "−"}
                      {formatEUR(Math.abs(month.balanceCents))}
                    </td>
                    <td className="fig py-2 text-right text-text-2">
                      {month.rolloverCents === null ? "–" : formatEUR(month.rolloverCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
