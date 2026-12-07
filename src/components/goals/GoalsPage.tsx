"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ChartFigure, LegendKey } from "@/components/charts/ChartFigure";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Range } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/Dialog";
import { Field, focusFirstInvalid, Input } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/icons";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import {
  ApiError,
  messageOf,
  request,
  type Goal,
  type GoalList,
  type GoalTransfers,
} from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { germanDay, germanMonth } from "@/lib/dates";
import { formatEUR, formatShortEUR } from "@/lib/money";
import { distribute } from "@/server/domain/rollover";
import { parseShare, sharesProblem } from "./shares";

const HATCH =
  "repeating-linear-gradient(135deg, var(--primary) 0 3px, color-mix(in srgb, var(--primary) 25%, transparent) 3px 6px)";
const GOAL_COLORS = ["var(--data)", "var(--data-2)", "#C98500", "#D55181", "#9085E9", "#199E70"];

const STATUS: Record<
  NonNullable<Goal["status"]>,
  { label: string; icon: IconName; color: string }
> = {
  ON_TRACK: { label: "Im Plan", icon: "check", color: "text-ok" },
  TIGHT: { label: "Knapp", icon: "warn", color: "text-warn" },
  LATE: { label: "Verzögert", icon: "over", color: "text-over" },
};

const REASONS: Record<NonNullable<GoalTransfers["months"][number]["reason"]>, string> = {
  OVER_BUDGET: "wurde das Budget überschritten",
  NOTHING_LEFT: "blieb vom Budget nichts übrig",
  NO_BOOKINGS: "gab es keine Buchungen",
  NO_OPEN_GOAL: "war kein Ziel offen",
};

function goalNote(goal: Goal): string {
  if (goal.currentCents >= goal.targetCents)
    return "Geschafft! Dieses Ziel bekommt keine Überträge mehr.";
  if (goal.status === null)
    return "Sobald ein Monat abgeschlossen ist, zeigen wir hier eine Prognose.";
  if (goal.projectedReachMonth === null)
    return "Beim jetzigen Tempo reicht es in den nächsten 12 Monaten nicht. Ein höherer Anteil am Restbudget hilft.";
  const reach = germanMonth(goal.projectedReachMonth);
  return goal.status === "LATE"
    ? `Beim jetzigen Tempo erreichst du das Ziel erst im ${reach}, also nach dem Zieldatum.`
    : `Beim jetzigen Tempo erreichst du das Ziel im ${reach}.`;
}

function GoalCard({ goal, onEdit }: { goal: Goal; onEdit: () => void }) {
  const projected = Math.min(
    goal.targetCents,
    goal.projectedAtTargetDateCents ?? goal.currentCents,
  );
  const nowPct = Math.min(100, (goal.currentCents / goal.targetCents) * 100);
  const projectedPct = Math.min(100, (projected / goal.targetCents) * 100);
  const status = goal.status ? STATUS[goal.status] : null;
  return (
    <section
      aria-labelledby={`goal-${goal.id}`}
      className="grid content-start gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`goal-${goal.id}`} className="text-[19px] font-bold tracking-[-0.01em]">
            {goal.name}
          </h2>
          <span className="text-[13px] text-text-2">Ziel bis {germanDay(goal.targetDate)}</span>
        </div>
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
      </div>
      <div className="flex items-baseline gap-2">
        <span className="fig text-[30px] font-semibold leading-none">
          {formatEUR(goal.currentCents)}
        </span>
        <span className="text-text-2">von {formatEUR(goal.targetCents)}</span>
      </div>
      <div
        role="img"
        aria-label={`${goal.name}: ${goal.pct} Prozent erreicht${goal.projectedAtTargetDateCents !== null ? `, bis zum Zieldatum voraussichtlich ${formatEUR(goal.projectedAtTargetDateCents)}` : ""}`}
        className="relative h-3.5 overflow-hidden rounded-full bg-raised"
      >
        <div
          className="absolute inset-y-0 left-0"
          style={{ width: `${projectedPct}%`, background: HATCH }}
        />
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-primary"
          style={{ width: `${nowPct}%` }}
        />
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-[13px] text-text-2">
        <span>
          <strong className="fig text-text">{goal.pct} %</strong> erreicht
        </span>
        {goal.projectedAtTargetDateCents !== null && (
          <span>
            schraffiert:{" "}
            <span className="fig text-text">{formatShortEUR(goal.projectedAtTargetDateCents)}</span>{" "}
            bis zum Zieldatum
          </span>
        )}
      </div>
      <p className="text-[14.5px] text-text-2">{goalNote(goal)}</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/prognose" className={buttonClasses("secondary")}>
          Prognose ansehen
        </Link>
        <Button variant="quiet" onClick={onEdit}>
          Bearbeiten
        </Button>
      </div>
    </section>
  );
}

function Shares({
  goals,
  example,
}: {
  goals: Goal[];
  example: { month: string; cents: number } | null;
}) {
  const client = useQueryClient();
  const toast = useToast();
  const [texts, setTexts] = useState<string[]>(() => goals.map((goal) => String(goal.sharePct)));
  const [dirty, setDirty] = useState(false);
  const values = texts.map(parseShare);
  const problem = sharesProblem(values);

  const save = useMutation({
    mutationFn: (shares: number[]) =>
      request("/api/goals/shares", {
        method: "PUT",
        body: {
          shares: goals.map((goal, index) => ({ goalId: goal.id, sharePct: shares[index] })),
        },
      }),
    onSuccess: () => {
      setDirty(false);
      toast("Verteilung gespeichert");
      void client.invalidateQueries({ queryKey: ["goals"] });
    },
    onError: (error) => toast(messageOf(error), "error"),
  });

  // With two goals the slider saves 500 ms after the last movement.
  useEffect(() => {
    if (goals.length !== 2 || !dirty || problem) return;
    const timer = setTimeout(() => save.mutate(values as number[]), 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new slider value saves
  }, [texts, dirty]);

  const parts =
    example && !problem
      ? distribute(
          example.cents,
          goals.map((goal, index) => ({
            ...goal,
            sharePct: values[index]!,
            currentCents: 0,
            targetCents: 1,
          })),
        )
      : [];
  const exampleText = example
    ? goals
        .map(
          (goal) =>
            `${formatEUR(parts.find((part) => part.goalId === goal.id)?.amountCents ?? 0)} ${goal.name}`,
        )
        .join(", ")
    : null;

  return (
    <section
      aria-labelledby="split-title"
      className="grid content-start gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
    >
      <div>
        <h2 id="split-title" className="text-[15px] font-bold tracking-[-0.01em]">
          Verteilung des Restbudgets
        </h2>
        <p className="text-[13.5px] text-text-2">
          Am Monatsende wird ungenutztes Budget automatisch auf deine Ziele verteilt.
        </p>
      </div>
      {goals.length === 2 ? (
        <>
          <Range
            label={
              <>
                Anteil für {goals[0]!.name}: <strong>{values[0]} %</strong>
              </>
            }
            value={values[0] ?? 0}
            min={0}
            max={100}
            step={5}
            format={(value) => `${value} %`}
            onChange={(value) => {
              setTexts([String(value), String(100 - value)]);
              setDirty(true);
            }}
          />
          <div
            role="img"
            aria-label={`${goals[0]!.name} ${values[0]} Prozent, ${goals[1]!.name} ${values[1]} Prozent`}
            className="flex h-10 overflow-hidden rounded-control text-[13px] font-semibold"
          >
            <div
              className="flex items-center truncate bg-[light-dark(color-mix(in_srgb,var(--data)_80%,#000),var(--data))] px-3 text-bg transition-[width] duration-300"
              style={{ width: `${values[0]}%` }}
            >
              {goals[0]!.name} {values[0]} %
            </div>
            <div
              className="flex items-center truncate bg-data-2 px-3 text-bg transition-[width] duration-300"
              style={{ width: `${values[1]}%` }}
            >
              {goals[1]!.name} {values[1]} %
            </div>
          </div>
        </>
      ) : (
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!problem) save.mutate(values as number[]);
          }}
        >
          {goals.map((goal, index) => (
            <Field key={goal.id} label={`Anteil für ${goal.name} in %`}>
              <Input
                inputMode="numeric"
                className="fig w-28 text-right"
                value={texts[index]}
                onChange={(event) => {
                  setTexts((current) =>
                    current.map((text, at) => (at === index ? event.target.value : text)),
                  );
                  setDirty(true);
                }}
              />
            </Field>
          ))}
          <p role="status" className={cn("text-sm", problem ? "text-warn" : "text-ok")}>
            Zusammen {values.reduce<number>((sum, value) => sum + (value ?? 0), 0)} %
            {problem ? `. ${problem}` : ", passt."}
          </p>
          <div>
            <Button
              type="submit"
              aria-disabled={Boolean(problem) || !dirty}
              loading={save.isPending}
            >
              Verteilung speichern
            </Button>
          </div>
        </form>
      )}
      {example && exampleText && !problem && (
        <p className="text-[14px] text-text-2">
          Am Beispiel {germanMonth(example.month).split(" ")[0]} mit {formatEUR(example.cents)}:{" "}
          {exampleText}.
        </p>
      )}
    </section>
  );
}

function Transfers({ data, goals }: { data: GoalTransfers; goals: Goal[] }) {
  const names = [
    ...new Map(
      data.months.flatMap((month) => month.goals.map((goal) => [goal.goalId, goal.name])),
    ).entries(),
  ];
  for (const goal of goals)
    if (!names.some(([id]) => id === goal.id)) names.push([goal.id, goal.name]);
  const colorOf = (id: string) =>
    GOAL_COLORS[names.findIndex(([known]) => known === id) % GOAL_COLORS.length]!;
  const top = Math.max(1, ...data.months.map((month) => month.rolloverCents));
  const empty = data.months.filter((month) => month.reason !== null);
  const short = (month: string) => germanMonth(month).split(" ")[0]!;

  return (
    <section
      aria-labelledby="transfers-title"
      className="grid min-w-0 content-start gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
    >
      <h2 id="transfers-title" className="text-[15px] font-bold tracking-[-0.01em]">
        Automatische Überträge
      </h2>
      {data.months.length === 0 ? (
        <p className="text-[14.5px] text-text-2">
          Noch kein Monat abgeschlossen. Der erste Übertrag kommt nach dem Monatsende.
        </p>
      ) : (
        <ChartFigure
          legend={names.map(([id, name]) => (
            <LegendKey key={id} color={colorOf(id)} kind="block">
              {name}
            </LegendKey>
          ))}
          table={{
            caption: "Überträge je Monat und Ziel",
            columns: ["Monat", ...names.map(([, name]) => name), "Zusammen"],
            rows: data.months.map((month) => [
              germanMonth(month.month),
              ...names.map(([id]) =>
                formatEUR(month.goals.find((goal) => goal.goalId === id)?.amountCents ?? 0),
              ),
              formatEUR(month.rolloverCents),
            ]),
          }}
        >
          <div
            role="img"
            aria-label={`Gestapelte Säulen der Überträge: ${data.months.map((month) => `${germanMonth(month.month)} ${formatEUR(month.rolloverCents)}`).join(", ")}`}
            className="grid h-44 items-end gap-3"
            style={{ gridTemplateColumns: `repeat(${data.months.length}, minmax(0, 1fr))` }}
          >
            {data.months.map((month) => (
              <div key={month.month} className="flex h-full flex-col justify-end gap-1">
                <span className="fig text-center text-[12px] text-text-2">
                  {formatShortEUR(month.rolloverCents)}
                </span>
                <div
                  className="flex flex-col-reverse overflow-hidden rounded-t-[6px]"
                  style={{ height: `${(month.rolloverCents / top) * 80}%` }}
                >
                  {month.goals.map((goal) => (
                    <div
                      key={goal.goalId}
                      style={{
                        height: `${(goal.amountCents / Math.max(1, month.rolloverCents)) * 100}%`,
                        background: colorOf(goal.goalId),
                      }}
                    />
                  ))}
                </div>
                <span aria-hidden="true" className="h-px bg-line-strong" />
              </div>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="grid gap-3 text-center text-[12px] text-muted"
            style={{ gridTemplateColumns: `repeat(${data.months.length}, minmax(0, 1fr))` }}
          >
            {data.months.map((month) => (
              <span key={month.month}>{short(month.month).slice(0, 3)}</span>
            ))}
          </div>
        </ChartFigure>
      )}
      {empty.map((month) => (
        <p key={month.month} className="text-[13.5px] text-text-2">
          Im {short(month.month)} {REASONS[month.reason!]}, deshalb gab es keinen Übertrag.
        </p>
      ))}
    </section>
  );
}

function GoalForm({ goal, onDone }: { goal?: Goal; onDone?: () => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState<number | null | undefined>(goal?.targetCents ?? null);
  const [date, setDate] = useState(goal?.targetDate ?? "");
  const [start, setStart] = useState<number | null | undefined>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  const save = useMutation({
    mutationFn: () =>
      goal
        ? request(`/api/goals/${goal.id}`, {
            method: "PATCH",
            body: { name: name.trim(), targetCents: target, targetDate: date },
          })
        : request("/api/goals", {
            method: "POST",
            body: {
              name: name.trim(),
              targetCents: target,
              targetDate: date,
              startCents: typeof start === "number" ? start : undefined,
            },
          }),
    onSuccess: () => {
      toast(goal ? "Sparziel gespeichert" : `Sparziel ${name.trim()} angelegt`);
      void client.invalidateQueries({ queryKey: ["goals"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
      if (!goal) {
        setName("");
        setTarget(null);
        setDate("");
        setStart(null);
      }
      onDone?.();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
        setErrors({
          name: error.fieldMessage("name"),
          target: error.fieldMessage("targetCents"),
          date: error.fieldMessage("targetDate"),
          start: error.fieldMessage("startCents"),
          form: error.message,
        });
        return;
      }
      setErrors({ form: messageOf(error) });
    },
  });

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = {
      name: name.trim() ? undefined : "Bitte gib dem Ziel einen Namen.",
      target:
        typeof target === "number" && target > 0
          ? undefined
          : "Bitte gib einen Zielbetrag ein, zum Beispiel 1.500,00.",
      date: date ? undefined : "Bitte wähle ein Zieldatum.",
      start: start === undefined ? "Bitte gib den Startbetrag als Betrag ein." : undefined,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return focusFirstInvalid(event.currentTarget);
    save.mutate();
  };

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-4">
      <div className={cn("grid gap-4", !goal && "sm:grid-cols-2 lg:grid-cols-4")}>
        <Field label="Name" error={errors.name}>
          <Input
            placeholder="z. B. Neues Fahrrad"
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Zielbetrag" error={errors.target}>
          <MoneyInput value={target ?? null} onValueChange={setTarget} placeholder="0,00" />
        </Field>
        <Field label="Zieldatum" error={errors.date}>
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
        {!goal && (
          <Field label="Startbetrag, optional" error={errors.start}>
            <MoneyInput value={start ?? null} onValueChange={setStart} placeholder="0,00" />
          </Field>
        )}
      </div>
      {errors.form && (
        <p role="alert" className="text-sm text-error">
          {errors.form}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {onDone && goal && (
          <Button variant="secondary" onClick={onDone}>
            Abbrechen
          </Button>
        )}
        <Button type="submit" loading={save.isPending}>
          {goal ? "Speichern" : "Sparziel anlegen"}
        </Button>
      </div>
    </form>
  );
}

function EditGoalDialog({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const archive = useMutation({
    mutationFn: () => request(`/api/goals/${goal.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast(`${goal.name} archiviert`);
      void client.invalidateQueries({ queryKey: ["goals"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
      onClose();
    },
    onError: (error) => toast(messageOf(error), "error"),
  });
  return (
    <Dialog open onClose={onClose} title={`${goal.name} bearbeiten`}>
      <div className="grid gap-5">
        <GoalForm goal={goal} onDone={onClose} />
        <div className="grid gap-2 border-t border-line pt-4">
          <p className="text-sm text-text-2">
            Archivierte Ziele bekommen keine Überträge mehr. Ihr Anteil geht an die anderen Ziele.
          </p>
          <div>
            <Button variant="danger" loading={archive.isPending} onClick={() => archive.mutate()}>
              Ziel archivieren
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

export function GoalsPage() {
  const goals = useQuery({ queryKey: ["goals"], queryFn: () => request<GoalList>("/api/goals") });
  const transfers = useQuery({
    queryKey: ["goals", "transfers"],
    queryFn: () => request<GoalTransfers>("/api/goals/transfers", { query: { months: 6 } }),
  });
  const [editing, setEditing] = useState<Goal | null>(null);

  const items = goals.data?.items ?? [];
  const lastWithRollover = transfers.data?.months
    .toReversed()
    .find((month) => month.rolloverCents > 0);

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-6 sm:px-8 md:py-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-text-2">
            {goals.data ? `${formatEUR(goals.data.totalCents)} insgesamt gespart` : " "}
          </p>
          <h1 className="mt-1 text-[clamp(2rem,4vw,3.25rem)] leading-none">Sparziele</h1>
        </div>
        <a href="#neues-ziel" className={buttonClasses("primary")}>
          <Icon name="plus" size={16} strokeWidth={2.6} />
          Neues Sparziel
        </a>
      </header>

      {goals.isPending ? (
        <div aria-busy="true" className="grid gap-5 md:grid-cols-2">
          {[0, 1].map((index) => (
            <div
              key={index}
              className="h-72 animate-pulse rounded-panel bg-panel motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : goals.isError ? (
        <p role="alert" className="text-error">
          {messageOf(goals.error)}
        </p>
      ) : items.length === 0 ? (
        <section className="grid justify-items-start gap-2 rounded-panel border border-line bg-panel p-6">
          <h2 className="text-[17px] font-bold">Noch kein Sparziel</h2>
          <p className="text-text-2">
            Lege unten ein Ziel an. Was am Monatsende vom Budget übrig bleibt, fließt dann
            automatisch hinein.
          </p>
        </section>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {items.map((goal) => (
            <GoalCard key={goal.id} goal={goal} onEdit={() => setEditing(goal)} />
          ))}
        </div>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          {items.length > 1 ? (
            <Shares
              key={items.map((goal) => `${goal.id}:${goal.sharePct}`).join()}
              goals={items}
              example={
                lastWithRollover
                  ? { month: lastWithRollover.month, cents: lastWithRollover.rolloverCents }
                  : null
              }
            />
          ) : (
            <section className="grid gap-2 rounded-panel border border-line bg-panel p-5 sm:p-6">
              <h2 className="text-[15px] font-bold tracking-[-0.01em]">
                Verteilung des Restbudgets
              </h2>
              <p className="text-[14.5px] text-text-2">
                Mit einem Ziel geht das ganze Restbudget in {items[0]!.name}.
              </p>
            </section>
          )}
          {transfers.data && <Transfers data={transfers.data} goals={items} />}
        </div>
      )}

      <section
        id="neues-ziel"
        aria-labelledby="new-goal"
        className="grid scroll-mt-6 gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
      >
        <h2 id="new-goal" className="text-[15px] font-bold tracking-[-0.01em]">
          Neues Sparziel anlegen
        </h2>
        <GoalForm />
      </section>

      {editing && <EditGoalDialog goal={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
