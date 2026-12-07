"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { FanChart } from "@/components/charts/small";
import { ExportForm } from "@/components/export/ExportForm";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/controls";
import { CategorySwatch } from "@/components/ui/display";
import { Select } from "@/components/ui/Field";
import { HelpTip } from "@/components/help/HelpTip";
import { Icon, type IconName } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import { messageOf, request, type Forecast, type Recommendations } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { addMonths, germanDay, germanMonth } from "@/lib/dates";
import { formatEUR, formatShortEUR } from "@/lib/money";
import { goalSentences } from "./sentences";

const HORIZONS = ["3", "6", "12"] as const;
type Horizon = (typeof HORIZONS)[number];

const GOAL_STATUS: Record<
  "ON_TRACK" | "TIGHT" | "LATE",
  { label: string; icon: IconName; color: string }
> = {
  ON_TRACK: { label: "Im Plan", icon: "check", color: "text-ok" },
  TIGHT: { label: "Knapp", icon: "warn", color: "text-warn" },
  LATE: { label: "Verzögert", icon: "over", color: "text-over" },
};

const monthName = (month: string) => germanMonth(month).split(" ")[0]!;

function KeyFigure({ label, value, note }: { label: string; value: string; note: ReactNode }) {
  return (
    <div className="grid content-start gap-1 rounded-panel border border-line bg-panel p-5">
      <span className="text-[13px] text-text-2">{label}</span>
      <span className="fig text-[24px] font-semibold leading-tight">{value}</span>
      <span className="text-[12.5px] text-muted">{note}</span>
    </div>
  );
}

function GoalFan({ data }: { data: Forecast }) {
  const [goalId, setGoalId] = useState(data.goals[0]?.id ?? "");
  const goal = data.goals.find((item) => item.id === goalId) ?? data.goals[0];
  if (!goal) {
    return (
      <section className="grid gap-2 rounded-panel border border-line bg-panel p-5 sm:p-6">
        <h2 className="text-[17px] font-bold">Noch kein Sparziel</h2>
        <p className="text-text-2">
          Lege ein Sparziel an, dann zeigen wir hier, wann du es voraussichtlich erreichst.{" "}
          <Link
            href="/sparziele#neues-ziel"
            className="font-medium text-ok underline underline-offset-4"
          >
            Sparziel anlegen
          </Link>
        </p>
      </section>
    );
  }
  const { head, sub } = goalSentences(goal, goal.months.at(-1));
  const months = goal.months;
  const dateIndex = months.findIndex((month) => month.month === goal.targetDate.slice(0, 7));
  const reachIndex = goal.projectedReachMonth
    ? months.findIndex((month) => month.month === goal.projectedReachMonth)
    : -1;
  const status = goal.status ? GOAL_STATUS[goal.status] : null;
  const end = months.at(-1)?.month;

  return (
    <section
      aria-labelledby="fan-title"
      className="grid min-w-0 gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <h2 id="fan-title" className="text-[15px] font-bold tracking-[-0.01em]">
            {goal.name}
            {end ? ` bis ${germanMonth(end)}` : ""}
          </h2>
          <p className="text-[20px] font-semibold leading-snug tracking-[-0.01em]">{head}</p>
          <p className="text-[14.5px] text-text-2">{sub}</p>
        </div>
        <div className="grid justify-items-end gap-2">
          {status && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 text-[13px] font-semibold",
                status.color,
              )}
            >
              <Icon name={status.icon} size={15} strokeWidth={2.2} />
              {status.label}
            </span>
          )}
          {data.goals.length > 1 && (
            <Select
              aria-label="Sparziel wählen"
              className="w-auto"
              value={goal.id}
              onChange={(event) => setGoalId(event.target.value)}
            >
              {data.goals.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      </div>
      <FanChart
        height={240}
        target={goal.targetCents}
        targetLabel={`Ziel ${formatShortEUR(goal.targetCents)}`}
        dateIndex={dateIndex >= 0 ? dateIndex : null}
        dateLabel={`Zieldatum ${germanDay(goal.targetDate)}`}
        reachIndex={reachIndex >= 0 ? reachIndex : null}
        label={`${goal.name}: ${head} ${sub}`}
        data={months.map((month) => ({
          label: monthName(month.month).slice(0, 3),
          expected: month.expectedCents,
          low: month.lowCents,
          high: month.highCents,
        }))}
      />
    </section>
  );
}

function RecommendationTable({
  data,
  recommendations,
}: {
  data: Forecast;
  recommendations?: Recommendations;
}) {
  const client = useQueryClient();
  const toast = useToast();
  const byCategory = new Map((recommendations?.items ?? []).map((item) => [item.categoryId, item]));
  const apply = useMutation({
    mutationFn: () =>
      request("/api/recommendations/apply", {
        method: "POST",
        body: { items: recommendations!.balance.items },
      }),
    onSuccess: () => {
      toast("Übernommen. Die neuen Budgets gelten ab dem nächsten Monat.");
      void client.invalidateQueries({ queryKey: ["recommendations"] });
      void client.invalidateQueries({ queryKey: ["budgets"] });
      void client.invalidateQueries({ queryKey: ["forecast"] });
    },
    onError: (error) => toast(messageOf(error), "error"),
  });
  const top = Math.max(
    1,
    ...data.categories.flatMap((row) => [row.budgetCents, row.expectedCents]),
  );

  return (
    <section
      aria-labelledby="reco-title"
      className="grid min-w-0 content-start gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
    >
      <div>
        <h2 id="reco-title" className="text-[15px] font-bold tracking-[-0.01em]">
          Empfehlungen je Kategorie
        </h2>
        <p className="text-[13.5px] text-text-2">
          Prognose pro Monat im Vergleich zum aktuellen Budget
        </p>
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-[13.5px]">
          <thead>
            <tr className="text-[12.5px] text-muted">
              <th scope="col" className="py-2 pr-3 font-medium">
                Kategorie
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Budget und Prognose
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Differenz
              </th>
              <th scope="col" className="py-2 font-medium">
                Empfehlung
              </th>
            </tr>
          </thead>
          <tbody>
            {data.categories.map((row) => {
              const item = byCategory.get(row.id);
              return (
                <tr key={row.id} className="border-t border-line">
                  <th scope="row" className="py-2.5 pr-3 font-medium">
                    <span className="inline-flex items-center gap-2">
                      <CategorySwatch color={row.color} />
                      {row.name}
                    </span>
                  </th>
                  <td className="py-2.5 pr-3">
                    <div
                      role="img"
                      aria-label={`${row.name}: Budget ${formatEUR(row.budgetCents)}, Prognose ${formatEUR(row.expectedCents)}`}
                      className="grid w-40 gap-1"
                    >
                      <div
                        className="h-1.5 rounded-full bg-text-2/60"
                        style={{ width: `${(row.budgetCents / top) * 100}%` }}
                      />
                      <div
                        className={cn(
                          "h-1.5 rounded-full",
                          row.differenceCents < 0 ? "bg-over" : "bg-data",
                        )}
                        style={{ width: `${(row.expectedCents / top) * 100}%` }}
                      />
                    </div>
                  </td>
                  <td
                    className={cn(
                      "fig py-2.5 pr-3 text-right",
                      row.differenceCents < 0 && "text-over",
                    )}
                  >
                    {row.differenceCents >= 0 ? "+" : "−"}
                    {formatShortEUR(Math.abs(Math.round(row.differenceCents / 100) * 100))}
                  </td>
                  <td className="py-2.5 text-text-2">
                    {item
                      ? `${item.kind === "RAISE" ? "Erhöhen" : "Senken"} auf ${formatShortEUR(item.proposedCents)}`
                      : row.differenceCents >= 0
                        ? "Passt"
                        : "Im Blick behalten"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[12.5px] text-muted">
        Grauer Balken: Budget. Farbiger Balken: erwartete Ausgaben pro Monat.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href="/budgets" className={buttonClasses("secondary")}>
          Budgets öffnen
        </Link>
        {recommendations && recommendations.items.length > 0 && (
          <Button loading={apply.isPending} onClick={() => apply.mutate()}>
            Empfehlungen übernehmen
          </Button>
        )}
      </div>
    </section>
  );
}

export function ForecastPage({ currentMonth }: { currentMonth: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requested = params.get("monate");
  const horizon: Horizon = HORIZONS.includes(requested as Horizon) ? (requested as Horizon) : "12";

  const forecast = useQuery({
    queryKey: ["forecast", horizon],
    queryFn: () => request<Forecast>("/api/forecast", { query: { months: horizon } }),
    placeholderData: (previous) => previous,
  });
  const recommendations = useQuery({
    queryKey: ["recommendations"],
    queryFn: () => request<Recommendations>("/api/recommendations"),
  });
  const data = forecast.data;
  const budget = data?.months[0]?.budgetCents ?? null;

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-6 sm:px-8 md:py-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-text-2">
            {data
              ? `Hochgerechnet aus ${data.basedOnMonths === 1 ? "dem letzten Monat" : `den letzten ${data.basedOnMonths} Monaten`} und deinen wiederkehrenden Buchungen`
              : " "}
          </p>
          <h1 className="mt-1 flex items-center gap-3 text-[clamp(2rem,4vw,3.25rem)] leading-none">
            Prognose <HelpTip term="prognose" />
          </h1>
        </div>
        <Segmented
          label="Prognosezeitraum"
          value={horizon}
          onChange={(value) => router.replace(`${pathname}?monate=${value}`, { scroll: false })}
          options={HORIZONS.map((value) => ({ value, label: `${value} Monate` }))}
        />
      </header>

      <p className="flex items-start gap-2 rounded-control border border-line-strong bg-panel px-4 py-3 text-[13.5px] text-text-2">
        <Icon name="info" size={17} className="mt-0.5 shrink-0" />
        {data?.disclaimer ??
          "Die Prognose ist eine Schätzung aus deinen bisherigen Buchungen, keine Garantie."}
      </p>

      {forecast.isError && (
        <p role="alert" className="text-error">
          {messageOf(forecast.error)}
        </p>
      )}

      {!data ? (
        <div aria-busy="true" className="grid gap-5">
          <div className="h-80 animate-pulse rounded-panel bg-panel motion-reduce:animate-none" />
          <div className="h-64 animate-pulse rounded-panel bg-panel motion-reduce:animate-none" />
        </div>
      ) : data.basedOnMonths === 0 ? (
        <section className="grid gap-2 rounded-panel border border-line bg-panel p-6">
          <h2 className="text-[17px] font-bold">Noch zu wenig Daten</h2>
          <p className="text-text-2">
            Sobald ein Monat mit Buchungen abgeschlossen ist, rechnen wir hier hoch, wie es
            weitergeht.
          </p>
        </section>
      ) : (
        <>
          <GoalFan key={horizon} data={data} />

          <section aria-label="Kennzahlen" className="grid gap-4 md:grid-cols-3">
            <KeyFigure
              label="Erwartete Ausgaben"
              value={formatEUR(data.summary.expectedTotalCents)}
              note={`im Schnitt ${formatEUR(data.summary.averageExpectedCents)} pro Monat`}
            />
            <KeyFigure
              label="Monate über Budget"
              value={String(data.summary.overMonths.length)}
              note={
                data.summary.overMonths.length
                  ? data.summary.overMonths.map(monthName).join(", ")
                  : "keiner"
              }
            />
            <KeyFigure
              label="Sparsumme aller Ziele am Ende"
              value={
                data.summary.savingsEndCents === null
                  ? "–"
                  : formatEUR(data.summary.savingsEndCents)
              }
              note={`heute ${formatEUR(data.summary.savingsTodayCents)}`}
            />
          </section>

          <section
            aria-labelledby="expected-title"
            className="grid min-w-0 gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
          >
            <h2 id="expected-title" className="text-[15px] font-bold tracking-[-0.01em]">
              Erwartete Ausgaben pro Monat
            </h2>
            <ColumnChart
              height={220}
              budget={budget}
              label={`Säulendiagramm der erwarteten Monatsausgaben von ${germanMonth(data.months[0]?.month ?? addMonths(currentMonth, 1))} an, mit Spanne`}
              data={data.months.map((month) => ({
                label: monthName(month.month).slice(0, 3),
                title: germanMonth(month.month),
                value: month.expectedCents,
                range: [month.lowCents, month.highCents],
              }))}
            />
          </section>

          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <RecommendationTable data={data} recommendations={recommendations.data} />
            <section
              id="export"
              aria-labelledby="export-title"
              className="grid scroll-mt-6 content-start gap-3 rounded-panel border border-line bg-panel p-5 sm:p-6"
            >
              <h2 id="export-title" className="text-[15px] font-bold tracking-[-0.01em]">
                Übersicht exportieren
              </h2>
              <p className="text-[13.5px] text-text-2">
                Eine kompakte Finanzübersicht, zum Beispiel als Nachweis für eine Kreditanfrage.
              </p>
              <ExportForm forecastMonths={Number(horizon) as 3 | 6 | 12} />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
