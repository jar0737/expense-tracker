"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import { controlClasses } from "@/components/ui/Field";
import { inputToCents } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import {
  ApiError,
  messageOf,
  request,
  type Category,
  type TransactionBulkCreated,
} from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { addMonths, germanMonth } from "@/lib/dates";
import { invalidateBookings } from "./shared";

interface Row {
  key: number;
  date: string;
  description: string;
  categoryId: string;
  amount: string;
  monthly: boolean;
}

const FIELD_NAMES: Record<string, string> = {
  date: "Datum",
  description: "Beschreibung",
  categoryId: "Kategorie",
  amountCents: "Betrag",
};

/** The problems of one row in plain German, or nothing. */
function rowProblem(row: Row): string | undefined {
  const missing = [];
  if (!row.date) missing.push("Datum");
  if (!row.description.trim()) missing.push("Beschreibung");
  if (!row.categoryId) missing.push("Kategorie");
  const cents = inputToCents(row.amount);
  if (typeof cents !== "number" || cents <= 0) missing.push("Betrag");
  return missing.length ? `Bitte prüfe: ${missing.join(", ")}.` : undefined;
}

let nextKey = 0;

const isEmpty = (row: Row) => !row.description.trim() && !row.amount.trim() && !row.categoryId;

/** Several bookings of one month at once; saved together or not at all. */
export function BulkEntry({ categories, today }: { categories: Category[]; today: string }) {
  const client = useQueryClient();
  const toast = useToast();
  const table = useRef<HTMLTableElement>(null);
  const month = addMonths(today.slice(0, 7), -1);
  const blank = (): Row => ({
    key: nextKey++,
    date: `${month}-01`,
    description: "",
    categoryId: "",
    amount: "",
    monthly: false,
  });
  const [rows, setRows] = useState<Row[]>(() => [blank(), blank(), blank(), blank()]);
  const [problems, setProblems] = useState<Record<number, string>>({});

  const change = (key: number, patch: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const save = useMutation({
    mutationFn: (filled: Row[]) =>
      request<TransactionBulkCreated>("/api/transactions/bulk", {
        method: "POST",
        body: {
          items: filled.map((row) => ({
            type: categories.find((category) => category.id === row.categoryId)?.kind ?? "EXPENSE",
            date: row.date,
            description: row.description.trim(),
            categoryId: row.categoryId,
            amountCents: inputToCents(row.amount),
            recurring: row.monthly ? { frequency: "MONTHLY" } : undefined,
          })),
        },
      }),
    onSuccess: (result) => {
      invalidateBookings(client);
      toast(result.count === 1 ? "1 Buchung gespeichert" : `${result.count} Buchungen gespeichert`);
      setRows([blank(), blank(), blank(), blank()]);
      setProblems({});
    },
    onError: (error, filled) => {
      const items =
        error instanceof ApiError
          ? (error.details as { items?: { index: number; field: string; message: string }[] })
              ?.items
          : undefined;
      if (!items) return toast(messageOf(error), "error");
      const next: Record<number, string> = {};
      for (const item of items) {
        const row = filled[item.index];
        if (row) next[row.key] = `${FIELD_NAMES[item.field] ?? "Eingabe"}: ${item.message}`;
      }
      setProblems(next);
      toast("Nichts gespeichert. Bitte korrigiere die markierten Zeilen.", "error");
    },
  });

  const onSave = () => {
    const filled = rows.filter((row) => !isEmpty(row));
    const next: Record<number, string> = {};
    for (const row of filled) {
      const problem = rowProblem(row);
      if (problem) next[row.key] = problem;
    }
    setProblems(next);
    if (filled.length === 0) return toast("Bitte fülle mindestens eine Zeile aus.", "error");
    if (Object.keys(next).length > 0) {
      table.current
        ?.querySelector<HTMLElement>("[aria-invalid='true'] input, [aria-invalid='true'] select")
        ?.focus();
      return toast("Nichts gespeichert. Bitte korrigiere die markierten Zeilen.", "error");
    }
    save.mutate(filled);
  };

  // Enter moves on to the next field, as Tab does.
  const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    if (event.key !== "Enter" || !(event.target instanceof HTMLElement)) return;
    event.preventDefault();
    const fields = Array.from(table.current?.querySelectorAll<HTMLElement>("input, select") ?? []);
    fields[fields.indexOf(event.target) + 1]?.focus();
  };

  const cell = cn(controlClasses, "h-11 min-w-0");
  const name = germanMonth(month).split(" ")[0];

  return (
    <section
      aria-labelledby="bulk-title"
      className="grid gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
    >
      <div>
        <h2 id="bulk-title" className="text-[15px] font-bold tracking-[-0.01em]">
          Monatserfassung für {name}
        </h2>
        <p className="text-[13.5px] text-text-2">
          Mehrere Buchungen auf einmal nachtragen, mit Tab oder Enter von Feld zu Feld
        </p>
      </div>
      <div className="relative overflow-x-auto">
        <table
          ref={table}
          onKeyDown={onKeyDown}
          className="w-full min-w-[720px] border-separate border-spacing-x-2 border-spacing-y-1.5 text-left text-[14px]"
        >
          <thead>
            <tr className="text-[12.5px] text-muted">
              <th scope="col" className="font-medium">
                Datum
              </th>
              <th scope="col" className="font-medium">
                Beschreibung
              </th>
              <th scope="col" className="font-medium">
                Kategorie
              </th>
              <th scope="col" className="font-medium">
                Betrag in €
              </th>
              <th scope="col" className="font-medium">
                Monatlich
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const problem = problems[row.key];
              const label = (field: string) => `${field}, Zeile ${index + 1}`;
              return [
                <tr
                  key={row.key}
                  aria-invalid={problem ? true : undefined}
                  className={cn(problem && "[&_input]:border-error [&_select]:border-error")}
                >
                  <td className="w-40">
                    <input
                      type="date"
                      aria-label={label("Datum")}
                      className={cell}
                      value={row.date}
                      onChange={(event) => change(row.key, { date: event.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={label("Beschreibung")}
                      className={cell}
                      maxLength={120}
                      value={row.description}
                      onChange={(event) => change(row.key, { description: event.target.value })}
                    />
                  </td>
                  <td className="w-48">
                    <select
                      aria-label={label("Kategorie")}
                      className={cell}
                      value={row.categoryId}
                      onChange={(event) => change(row.key, { categoryId: event.target.value })}
                    >
                      <option value="">Bitte wählen</option>
                      <optgroup label="Ausgaben">
                        {categories
                          .filter((category) => category.kind === "EXPENSE")
                          .map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.name}
                            </option>
                          ))}
                      </optgroup>
                      <optgroup label="Einnahmen">
                        {categories
                          .filter((category) => category.kind === "INCOME")
                          .map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.name}
                            </option>
                          ))}
                      </optgroup>
                    </select>
                  </td>
                  <td className="w-36">
                    <input
                      inputMode="decimal"
                      aria-label={label("Betrag")}
                      className={cn(cell, "fig text-right")}
                      value={row.amount}
                      onChange={(event) => change(row.key, { amount: event.target.value })}
                    />
                  </td>
                  <td className="w-24 text-center">
                    <input
                      type="checkbox"
                      aria-label={label("Monatlich wiederkehrend")}
                      className="size-5 accent-[var(--color-primary)]"
                      checked={row.monthly}
                      onChange={(event) => change(row.key, { monthly: event.target.checked })}
                    />
                  </td>
                </tr>,
                problem && (
                  <tr key={`${row.key}-problem`}>
                    <td colSpan={5} role="alert" className="pb-1 text-[13px] text-error">
                      Zeile {index + 1}: {problem}
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap justify-between gap-3">
        <Button variant="quiet" onClick={() => setRows((current) => [...current, blank()])}>
          Zeile hinzufügen
        </Button>
        <Button loading={save.isPending} loadingLabel="Wird gespeichert …" onClick={onSave}>
          Alle speichern
        </Button>
      </div>
    </section>
  );
}
