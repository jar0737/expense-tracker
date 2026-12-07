"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { BulletBar, HeatGrid } from "@/components/charts/small";
import { invalidateBookings } from "@/components/transactions/shared";
import { Button, IconButton } from "@/components/ui/Button";
import { Range } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/Dialog";
import { CategorySwatch, StatusLabel } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/Field";
import { HelpTip } from "@/components/help/HelpTip";
import { Icon } from "@/components/ui/icons";
import { centsToInput, inputToCents, MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import {
  ApiError,
  messageOf,
  request,
  type BudgetHistory,
  type BudgetMonth,
  type Recommendations,
} from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { addMonths, germanMonth } from "@/lib/dates";
import { formatEUR, formatShortEUR } from "@/lib/money";
import { CATEGORY_COLORS, categoryColor } from "@/lib/palette";
import { categoryStatus } from "@/server/domain/budget";

type Row = BudgetMonth["categories"][number];

const HATCH =
  "repeating-linear-gradient(135deg, var(--over) 0 3px, color-mix(in srgb, var(--over) 35%, transparent) 3px 6px)";

const COLOR_NAMES: Record<string, string> = {
  "#3987E5": "Blau",
  "#D95926": "Orange",
  "#199E70": "Grün",
  "#C98500": "Ocker",
  "#D55181": "Pink",
  "#008300": "Dunkelgrün",
  "#9085E9": "Violett",
};

/** Width is the budget, the fill height what was spent; hatched when over. */
function Allocation({ data }: { data: BudgetMonth }) {
  const rows = data.categories.filter((row) => row.budgetCents > 0);
  const assigned = Math.max(1, data.assignedCents);
  return (
    <div className="grid gap-3">
      <div
        role="img"
        aria-label={`Aufteilung des Monatsbudgets: ${rows.map((row) => `${row.name} ${formatShortEUR(row.budgetCents)}, ${row.utilizationPct} Prozent ausgegeben`).join("; ")}`}
        className="flex h-24 gap-1"
      >
        {rows.map((row) => (
          <div
            key={row.id}
            className="relative overflow-hidden rounded-[6px]"
            style={{
              width: `${(row.budgetCents / assigned) * 100}%`,
              background: `color-mix(in srgb, ${categoryColor(row.color)} 22%, transparent)`,
            }}
          >
            <div
              className="absolute inset-x-0 bottom-0 transition-[height] duration-500"
              style={{
                height: `${Math.min(100, row.utilizationPct)}%`,
                background: categoryColor(row.color),
              }}
            />
            {row.status === "OVER" && (
              <div className="absolute inset-x-0 top-0 h-3" style={{ background: HATCH }} />
            )}
          </div>
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-text-2">
        {rows.map((row) => (
          <li key={row.id} className="inline-flex items-center gap-2">
            <CategorySwatch color={row.color} />
            {row.name} <span className="fig text-text">{formatShortEUR(row.budgetCents)}</span>
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-muted">
        Breite zeigt das Budget, die Füllhöhe den bereits ausgegebenen Anteil. Schraffiert bedeutet
        überschritten.
      </p>
    </div>
  );
}

function Recommendation({
  data,
  history,
  rows,
  month,
  onAdjust,
}: {
  data: Recommendations;
  history?: BudgetHistory;
  rows: Row[];
  month: string;
  onAdjust: (drafts: Record<string, number>) => void;
}) {
  const client = useQueryClient();
  const toast = useToast();
  const nameOf = (id: string) => rows.find((row) => row.id === id)?.name ?? "";
  const move = data.balance.moves[0];
  const first = data.items[0];
  const title = move
    ? `Empfehlung: ${formatShortEUR(move.amountCents)} von ${nameOf(move.fromCategoryId)} zu ${nameOf(move.toCategoryId)} verschieben`
    : first
      ? `Empfehlung: ${first.name} ${first.kind === "RAISE" ? "erhöhen" : "senken"} auf ${formatShortEUR(first.proposedCents)}`
      : "";

  const apply = useMutation({
    mutationFn: () =>
      request("/api/recommendations/apply", {
        method: "POST",
        body: { items: data.balance.items },
      }),
    onSuccess: () => {
      toast(`Übernommen. Die neuen Budgets gelten ab ${germanMonth(addMonths(month, 1))}.`);
      void client.invalidateQueries({ queryKey: ["recommendations"] });
      void client.invalidateQueries({ queryKey: ["budgets"] });
    },
    onError: (error) => toast(messageOf(error), "error"),
  });
  const dismiss = useMutation({
    mutationFn: () =>
      Promise.all(
        data.items.map((item) =>
          request("/api/recommendations/dismiss", {
            method: "POST",
            body: { categoryId: item.categoryId },
          }),
        ),
      ),
    onSuccess: () => {
      toast("Ausgeblendet. Wir schlagen das 3 Monate lang nicht mehr vor.");
      void client.invalidateQueries({ queryKey: ["recommendations"] });
    },
    onError: (error) => toast(messageOf(error), "error"),
  });

  const involved = new Set(data.items.map((item) => item.categoryId));
  const heatRows = (history?.categories ?? [])
    .filter((row) => involved.size === 0 || involved.has(row.id))
    .map((row) => ({
      label: (
        <span className="inline-flex items-center gap-2">
          <CategorySwatch color={row.color} />
          {row.name}
        </span>
      ),
      values: row.utilizationPct,
    }));

  return (
    <section
      aria-labelledby="reco-title"
      className="grid grid-cols-1 gap-6 rounded-panel border border-line bg-panel p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div className="grid content-start gap-3">
        {data.items.length === 0 ? (
          <>
            <h2 id="reco-title" className="text-[15px] font-bold tracking-[-0.01em]">
              Empfehlungen
            </h2>
            <p className="text-[14.5px] text-text-2">
              {data.reason ??
                "Deine Budgets passen gut zu deinen Ausgaben. Im Moment gibt es nichts zu ändern."}
            </p>
          </>
        ) : (
          <>
            <div className="flex items-start gap-3">
              <Icon name="info" size={20} className="mt-0.5 shrink-0 text-primary" />
              <h2 id="reco-title" className="text-[17px] font-bold tracking-[-0.01em]">
                {title}
              </h2>
            </div>
            <ul className="grid gap-1.5 text-[14.5px] text-text-2">
              {data.items.map((item) => (
                <li key={item.categoryId}>{item.reason}</li>
              ))}
              {data.balance.netCents === 0 && <li>Dein Gesamtbudget bleibt gleich.</li>}
            </ul>
            <div className="mt-1 flex flex-wrap gap-2">
              <Button loading={apply.isPending} onClick={() => apply.mutate()}>
                Übernehmen
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  onAdjust(
                    Object.fromEntries(
                      data.balance.items.map((item) => [item.categoryId, item.amountCents]),
                    ),
                  )
                }
              >
                Anpassen
              </Button>
              <Button variant="quiet" loading={dismiss.isPending} onClick={() => dismiss.mutate()}>
                Ignorieren
              </Button>
            </div>
          </>
        )}
      </div>
      {history && heatRows.length > 0 && (
        <div className="grid min-w-0 content-start gap-2">
          <h3 className="text-[13.5px] font-semibold text-text-2">
            Auslastung in den letzten 6 Monaten
          </h3>
          <div className="min-w-0 overflow-x-auto">
            <HeatGrid
              columns={history.months.map((value) => germanMonth(value).slice(0, 3))}
              rows={heatRows}
              label={`Auslastung je Monat für ${history.categories
                .filter((row) => involved.size === 0 || involved.has(row.id))
                .map((row) => row.name)
                .join(" und ")}`}
              format={(value) => `${value} %`}
              max={130}
              overAt={100}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function NewCategory({ usedColors }: { usedColors: string[] }) {
  const client = useQueryClient();
  const toast = useToast();
  const free = CATEGORY_COLORS.find((color) => !usedColors.includes(color)) ?? CATEGORY_COLORS[0];
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(free);
  const [budget, setBudget] = useState<number | null | undefined>(null);
  const [error, setError] = useState<string>();
  const swatches = useRef<(HTMLButtonElement | null)[]>([]);

  const create = useMutation({
    mutationFn: () =>
      request("/api/categories", {
        method: "POST",
        body: {
          name: name.trim(),
          kind: "EXPENSE",
          color,
          budgetCents: typeof budget === "number" ? budget : undefined,
        },
      }),
    onSuccess: () => {
      toast(`Kategorie ${name.trim()} angelegt`);
      setName("");
      setBudget(null);
      void client.invalidateQueries({ queryKey: ["budgets"] });
      void client.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (failure) => setError(messageOf(failure)),
  });

  const onSwatchKey = (event: KeyboardEvent, index: number) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + CATEGORY_COLORS.length) % CATEGORY_COLORS.length;
    setColor(CATEGORY_COLORS[next]!);
    swatches.current[next]?.focus();
  };

  return (
    <section
      aria-labelledby="new-category"
      className="grid content-start gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
    >
      <h2 id="new-category" className="text-[15px] font-bold tracking-[-0.01em]">
        Neue Kategorie
      </h2>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return setError("Bitte gib einen Namen ein.");
          if (budget === undefined)
            return setError("Bitte gib das Budget als Betrag ein, zum Beispiel 50,00.");
          setError(undefined);
          create.mutate();
        }}
      >
        <Field label="Name">
          <Input
            placeholder="z. B. Haustier"
            maxLength={50}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div role="radiogroup" aria-label="Farbe" className="grid gap-2">
          <span className="text-sm font-medium text-text-2">Farbe</span>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_COLORS.map((swatch, index) => (
              <button
                key={swatch}
                ref={(element) => {
                  swatches.current[index] = element;
                }}
                type="button"
                role="radio"
                aria-checked={swatch === color}
                aria-label={COLOR_NAMES[swatch] ?? swatch}
                tabIndex={swatch === color ? 0 : -1}
                onKeyDown={(event) => onSwatchKey(event, index)}
                onClick={() => setColor(swatch)}
                className={cn(
                  "grid size-11 place-items-center rounded-full border-2",
                  swatch === color ? "border-text" : "border-transparent",
                )}
              >
                <span className="size-7 rounded-full" style={{ background: swatch }} />
              </button>
            ))}
          </div>
        </div>
        <Field label="Monatliches Budget">
          <MoneyInput value={budget ?? null} onValueChange={setBudget} placeholder="0,00" />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-sm text-text-2">
            Vorschau
            <span className="inline-flex items-center gap-2 rounded-full border border-line-strong px-3 py-1 text-text">
              <CategorySwatch color={color} />
              {name.trim() || "Neue Kategorie"}
            </span>
          </span>
          <Button type="submit" loading={create.isPending}>
            Kategorie anlegen
          </Button>
        </div>
      </form>
    </section>
  );
}

function DeleteDialog({ row, rows, onClose }: { row: Row; rows: Row[]; onClose: () => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const others = rows.filter((other) => other.id !== row.id);
  const [usage, setUsage] = useState<{
    transactionCount: number;
    ruleCount: number;
    templateCount: number;
  } | null>(null);
  const [target, setTarget] = useState(
    others.find((other) => other.name === "Sonstiges")?.id ?? others[0]?.id ?? "",
  );
  const [error, setError] = useState<string>();

  const remove = useMutation({
    mutationFn: (moveTo?: string) =>
      request(`/api/categories/${row.id}`, { method: "DELETE", query: { moveTo } }),
    onSuccess: () => {
      toast(`Kategorie ${row.name} gelöscht`);
      invalidateBookings(client);
      void client.invalidateQueries({ queryKey: ["categories"] });
      onClose();
    },
    onError: (failure) => {
      if (failure instanceof ApiError && failure.code === "CATEGORY_IN_USE") {
        setUsage(
          failure.details as { transactionCount: number; ruleCount: number; templateCount: number },
        );
        return;
      }
      setError(messageOf(failure));
    },
  });

  const parts = usage
    ? [
        usage.transactionCount &&
          `${usage.transactionCount} ${usage.transactionCount === 1 ? "Buchung" : "Buchungen"}`,
        usage.ruleCount &&
          `${usage.ruleCount} ${usage.ruleCount === 1 ? "wiederkehrende Buchung" : "wiederkehrende Buchungen"}`,
        usage.templateCount &&
          `${usage.templateCount} ${usage.templateCount === 1 ? "Vorlage" : "Vorlagen"}`,
      ].filter(Boolean)
    : [];

  return (
    <Dialog open onClose={onClose} title={`Kategorie ${row.name} löschen?`}>
      <div className="grid gap-4">
        {usage ? (
          <>
            <p className="text-[14.5px] text-text-2">
              {parts.join(", ")}{" "}
              {parts.length === 1 && usage.transactionCount === 1 ? "ist" : "sind"} dieser Kategorie
              zugeordnet. Wähle, wohin sie verschoben werden.
            </p>
            <Field label="Verschieben nach">
              <Select value={target} onChange={(event) => setTarget(event.target.value)}>
                {others.map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.name}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        ) : (
          <p className="text-[14.5px] text-text-2">
            Die Kategorie verschwindet aus deinen Budgets.
          </p>
        )}
        {row.budgetCents > 0 && (
          <p className="text-[14.5px] text-text-2">
            Das Budget von {formatEUR(row.budgetCents)} wird frei und kann neu verteilt werden.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Abbrechen
          </Button>
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={() => remove.mutate(usage ? target : undefined)}
          >
            {usage ? "Löschen und verschieben" : "Löschen"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function RenameDialog({ row, onClose }: { row: Row; onClose: () => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(row.name);
  const [color, setColor] = useState(row.color);
  const save = useMutation({
    mutationFn: () =>
      request(`/api/categories/${row.id}`, { method: "PATCH", body: { name: name.trim(), color } }),
    onSuccess: () => {
      toast("Kategorie gespeichert");
      invalidateBookings(client);
      void client.invalidateQueries({ queryKey: ["categories"] });
      onClose();
    },
    onError: (failure) => toast(messageOf(failure), "error"),
  });
  return (
    <Dialog open onClose={onClose} title="Kategorie bearbeiten">
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) save.mutate();
        }}
      >
        <Field label="Name" error={name.trim() ? undefined : "Bitte gib einen Namen ein."}>
          <Input maxLength={50} value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Farbe">
          <Select value={color} onChange={(event) => setColor(event.target.value)}>
            {[...new Set([row.color, ...CATEGORY_COLORS])].map((swatch) => (
              <option key={swatch} value={swatch}>
                {COLOR_NAMES[swatch] ?? swatch}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Abbrechen
          </Button>
          <Button type="submit" loading={save.isPending}>
            Speichern
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function BudgetsPage({ month }: { month: string }) {
  const client = useQueryClient();
  const toast = useToast();
  const budgets = useQuery({
    queryKey: ["budgets", month],
    queryFn: () => request<BudgetMonth>(`/api/budgets/${month}`),
  });
  const recommendations = useQuery({
    queryKey: ["recommendations"],
    queryFn: () => request<Recommendations>("/api/recommendations"),
  });
  const history = useQuery({
    queryKey: ["budgets", "history"],
    queryFn: () => request<BudgetHistory>("/api/budgets/history", { query: { months: 6 } }),
  });

  const [threshold, setThreshold] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [renaming, setRenaming] = useState<Row | null>(null);
  const table = useRef<HTMLElement>(null);
  const thr = threshold ?? budgets.data?.warnThresholdPct ?? 80;

  // Saves the threshold 500 ms after the last movement of the slider.
  useEffect(() => {
    if (threshold === null || threshold === budgets.data?.warnThresholdPct) return;
    const timer = setTimeout(() => {
      request("/api/me/settings", { method: "PATCH", body: { warnThresholdPct: threshold } })
        .then(() => {
          toast(`Warnung ab ${threshold} % gespeichert`);
          void client.invalidateQueries({ queryKey: ["budgets"] });
          void client.invalidateQueries({ queryKey: ["dashboard"] });
          void client.invalidateQueries({ queryKey: ["profile"] });
        })
        .catch((error: unknown) => toast(messageOf(error), "error"));
    }, 500);
    return () => clearTimeout(timer);
  }, [threshold, budgets.data?.warnThresholdPct, client, toast]);

  const saveBudget = useMutation({
    mutationFn: (item: { categoryId: string; amountCents: number }) =>
      request(`/api/budgets/${month}`, { method: "PUT", body: { items: [item] } }),
    onSuccess: (_, item) => {
      setDrafts(({ [item.categoryId]: _saved, ...rest }) => rest);
      toast("Budget gespeichert");
      invalidateBookings(client);
      void client.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (error) => toast(messageOf(error), "error"),
  });

  if (budgets.isPending) {
    return (
      <div aria-busy="true" className="mx-auto grid max-w-[1200px] gap-5 px-4 py-6 sm:px-8">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="h-48 animate-pulse rounded-panel bg-panel motion-reduce:animate-none"
          />
        ))}
      </div>
    );
  }
  if (budgets.isError) {
    return (
      <p role="alert" className="mx-auto max-w-[1200px] px-4 py-6 text-error sm:px-8">
        {messageOf(budgets.error)}
      </p>
    );
  }
  const data = budgets.data;
  const rows = data.categories;

  const onBudgetKey = (event: KeyboardEvent<HTMLInputElement>, row: Row) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setDrafts(({ [row.id]: _dropped, ...rest }) => rest);
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    const cents = inputToCents(drafts[row.id] ?? centsToInput(row.budgetCents));
    if (typeof cents !== "number" && cents !== null)
      return toast("Bitte gib das Budget als Betrag ein, zum Beispiel 120,00.", "error");
    saveBudget.mutate({ categoryId: row.id, amountCents: cents ?? 0 });
  };

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-6 sm:px-8 md:py-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-text-2">{germanMonth(month)}</p>
          <h1 className="mt-1 text-[clamp(2rem,4vw,3.25rem)] leading-none">Budgets</h1>
        </div>
        <details className="max-w-sm text-sm text-text-2">
          <summary className="cursor-pointer font-medium text-text">Was ist ein Budget?</summary>
          <p className="mt-2">
            Der Betrag, den du pro Monat für eine Kategorie einplanst. Was am Monatsende übrig
            bleibt, fließt automatisch in deine Sparziele.
          </p>
        </details>
      </header>

      <section
        aria-labelledby="alloc-title"
        className="grid min-w-0 gap-5 rounded-panel border border-line bg-panel p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <h2 id="alloc-title" className="text-[15px] font-bold tracking-[-0.01em]">
              So ist dein Monatsbudget verteilt <HelpTip term="budget" className="ml-1" />
            </h2>
            <p className="mt-1 text-[14.5px] text-text-2">
              <span className="fig text-[22px] font-semibold text-text">
                {formatEUR(data.totalCents)}
              </span>{" "}
              {data.freeCents === null || data.freeCents === 0
                ? "vollständig verteilt"
                : data.freeCents > 0
                  ? `${formatEUR(data.freeCents)} noch nicht verteilt`
                  : `${formatEUR(-data.freeCents)} mehr verteilt als geplant`}
            </p>
          </div>
          <div className="w-full max-w-xs">
            <Range
              label={
                <>
                  Warnung ab <strong>{thr} %</strong> Auslastung
                </>
              }
              value={thr}
              min={50}
              max={100}
              step={5}
              format={(value) => `${value} %`}
              onChange={setThreshold}
            />
          </div>
        </div>
        <Allocation data={data} />
      </section>

      {recommendations.data && (
        <Recommendation
          data={recommendations.data}
          history={history.data}
          rows={rows}
          month={month}
          onAdjust={(values) => {
            setDrafts(
              Object.fromEntries(
                Object.entries(values).map(([id, cents]) => [id, centsToInput(cents)]),
              ),
            );
            table.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            toast("Die Vorschläge stehen in der Tabelle. Enter speichert eine Zeile.");
          }}
        />
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section
          ref={table}
          aria-labelledby="categories-title"
          className="grid min-w-0 gap-3 rounded-panel border border-line bg-panel py-5 sm:py-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 sm:px-6">
            <h2 id="categories-title" className="text-[15px] font-bold tracking-[-0.01em]">
              Kategorien
            </h2>
            <span className="inline-flex items-center gap-1.5 text-[13px] text-text-2">
              Status bei Warnschwelle {thr} % <HelpTip term="warnschwelle" />
            </span>
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="text-[12.5px] text-muted">
                  <th scope="col" className="py-2 pr-3 pl-5 font-medium sm:pl-6">
                    Kategorie
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Budget in €
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Ausgegeben
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      Auslastung <HelpTip term="auslastung" />
                    </span>
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    <span className="sr-only">Aktionen</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const status = categoryStatus(row.spentCents, row.budgetCents, thr);
                  const draft = drafts[row.id];
                  return (
                    <tr key={row.id} className="border-t border-line">
                      <td className="py-2 pr-3 pl-5 sm:pl-6">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <CategorySwatch color={row.color} />
                          {row.name}
                        </span>
                      </td>
                      <td className="py-2 pr-3">
                        <input
                          inputMode="decimal"
                          aria-label={`Budget ${row.name}`}
                          aria-describedby="budget-hint"
                          className={cn(
                            "fig h-10 w-28 rounded-cell border bg-bg px-3 text-right outline-none focus-visible:border-primary",
                            draft !== undefined ? "border-primary" : "border-line-strong",
                          )}
                          value={draft ?? centsToInput(row.budgetCents)}
                          onChange={(event) =>
                            setDrafts((current) => ({ ...current, [row.id]: event.target.value }))
                          }
                          onKeyDown={(event) => onBudgetKey(event, row)}
                        />
                      </td>
                      <td className="fig py-2 pr-3 text-right">{formatEUR(row.spentCents)}</td>
                      <td className="py-2 pr-3">
                        <div className="flex min-w-36 items-center gap-2">
                          <BulletBar
                            className="flex-1"
                            thin
                            spentCents={row.spentCents}
                            budgetCents={row.budgetCents}
                            thresholdPct={thr}
                            label={`${row.name}: ${row.utilizationPct} Prozent des Budgets`}
                          />
                          <span className="fig w-12 text-right text-[13px] text-text-2">
                            {row.budgetCents > 0 ? `${row.utilizationPct} %` : "–"}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 pr-3">
                        <StatusLabel status={status} />
                      </td>
                      <td className="py-1 pr-3">
                        <span className="flex justify-end">
                          <IconButton
                            icon="edit"
                            aria-label={`${row.name} bearbeiten`}
                            onClick={() => setRenaming(row)}
                          />
                          <IconButton
                            icon="trash"
                            aria-label={`${row.name} löschen`}
                            onClick={() => setDeleting(row)}
                          />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p id="budget-hint" className="px-5 text-[13px] text-muted sm:px-6">
            Budget ändern: Betrag eingeben, Enter speichert, Esc bricht ab. Gilt ab{" "}
            {germanMonth(month)}.
          </p>
        </section>
        <NewCategory usedColors={rows.map((row) => row.color)} />
      </div>

      {deleting && <DeleteDialog row={deleting} rows={rows} onClose={() => setDeleting(null)} />}
      {renaming && <RenameDialog row={renaming} onClose={() => setRenaming(null)} />}
    </div>
  );
}
