"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { Button, buttonClasses, IconButton } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/Dialog";
import { CategorySwatch } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/Toast";
import {
  messageOf,
  request,
  type AlertList,
  type Category,
  type Transaction,
  type TransactionList,
  type TransactionSummary,
} from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { germanDay, germanMonth } from "@/lib/dates";
import { formatEUR, formatShortEUR } from "@/lib/money";
import { EditTransactionDialog } from "./EditTransactionDialog";
import { invalidateBookings, recentMonths } from "./shared";

type TypeFilter = "alle" | "ausgaben" | "einnahmen";

interface Filter {
  q: string;
  month: string | null;
  categoryId: string;
  type: TypeFilter;
  flagged: boolean;
}

function readFilter(params: URLSearchParams, currentMonth: string): Filter {
  const month = params.get("monat");
  const type = params.get("typ");
  return {
    q: params.get("q") ?? "",
    month: month === "alle" ? null : month && /^\d{4}-\d{2}$/.test(month) ? month : currentMonth,
    categoryId: params.get("kategorie") ?? "",
    type: type === "ausgaben" || type === "einnahmen" ? type : "alle",
    flagged: params.get("auffaellig") === "1",
  };
}

function writeFilter(filter: Filter, currentMonth: string): string {
  const params = new URLSearchParams();
  if (filter.q) params.set("q", filter.q);
  if (filter.month === null) params.set("monat", "alle");
  else if (filter.month !== currentMonth) params.set("monat", filter.month);
  if (filter.categoryId) params.set("kategorie", filter.categoryId);
  if (filter.type !== "alle") params.set("typ", filter.type);
  if (filter.flagged) params.set("auffaellig", "1");
  const text = params.toString();
  return text ? `?${text}` : "";
}

function Mark({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "warn" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-control border px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap",
        tone === "warn" ? "border-warn/50 text-warn" : "border-line-strong text-text-2",
      )}
    >
      {children}
    </span>
  );
}

/** Spending per day; the day with the fixed costs is capped so the other days stay readable. */
function DailyColumns({ summary, month }: { summary: TransactionSummary; month: string }) {
  const values = summary.expensePerDayCents;
  const sorted = values.filter((value) => value > 0).toSorted((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length * 0.9)] ?? 0;
  const cap = typical > 0 ? typical * 1.6 : Infinity;
  const capped = values.findIndex((value) => value > cap);
  const name = germanMonth(month).split(" ")[0];
  return (
    <section
      aria-label="Ausgaben pro Tag"
      className="grid gap-3 rounded-panel border border-line bg-panel p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-bold tracking-[-0.01em]">Ausgaben pro Tag</h2>
        <span className="text-[13px] text-text-2">
          Im Schnitt ohne Fixkosten{" "}
          <span className="fig text-text">{formatEUR(summary.averageDailyVariableCents)}</span> pro
          Tag
        </span>
      </div>
      <ColumnChart
        height={150}
        label={`Ausgaben pro Tag im ${name}${capped >= 0 ? `, der ${capped + 1}. gekappt` : ""}`}
        data={values.map((value, index) => ({
          label: index % 7 === 0 || index === values.length - 1 ? `${index + 1}.` : "",
          title: `${index + 1}. ${name}${value > cap ? " (gekappt)" : ""}`,
          value: Math.min(value, cap === Infinity ? value : Math.round(cap)),
        }))}
        table={{
          caption: `Ausgaben pro Tag im ${name}`,
          columns: ["Tag", "Ausgaben"],
          rows: values.map((value, index) => [`${index + 1}. ${name}`, formatEUR(value)]),
        }}
      />
      {capped >= 0 && (
        <p className="text-[13px] text-muted">
          Der {capped + 1}. enthält die Fixkosten ({formatEUR(values[capped]!)}) und ist gekappt
          dargestellt.
        </p>
      )}
    </section>
  );
}

function AnomalyNotice({ onReview }: { onReview: () => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const alerts = useQuery({
    queryKey: ["alerts", "open"],
    queryFn: () => request<AlertList>("/api/alerts", { query: { open: "true" } }),
  });
  const anomaly = alerts.data?.items.find((alert) => alert.kind === "ANOMALY");
  const ack = useMutation({
    mutationFn: (id: string) => request(`/api/alerts/${id}/ack`, { method: "POST" }),
    onSuccess: () => {
      toast("Danke, die Warnung ist erledigt.");
      invalidateBookings(client);
    },
    onError: (error) => toast(messageOf(error), "error"),
  });
  if (!anomaly) return null;
  return (
    <section
      role="alert"
      className="flex flex-wrap items-center gap-4 rounded-panel border border-warn/40 bg-panel p-5"
    >
      <Icon name="warn" size={22} strokeWidth={2.2} className="text-warn" />
      <div className="min-w-0 flex-1">
        <strong className="block font-semibold">Ungewöhnliches Ausgabeverhalten</strong>
        <span className="text-[14.5px] text-text-2">
          {anomaly.message} Sie sind unten markiert.
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" loading={ack.isPending} onClick={() => ack.mutate(anomaly.id)}>
          Das war ich
        </Button>
        <Button onClick={onReview}>Buchungen prüfen</Button>
      </div>
    </section>
  );
}

async function downloadCsv() {
  const response = await fetch("/api/export", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ format: "csv", include: { transactions: true, budgets: true } }),
  });
  if (!response.ok) throw new Error("export");
  const name =
    /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ??
    "export.csv";
  const url = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  URL.revokeObjectURL(url);
}

export function TransactionsPage({
  categories,
  currentMonth,
}: {
  categories: Category[];
  currentMonth: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const client = useQueryClient();
  const toast = useToast();
  const filter = readFilter(params, currentMonth);
  const [search, setSearch] = useState(filter.q);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [exporting, setExporting] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const update = (next: Partial<Filter>) =>
    router.replace(`${pathname}${writeFilter({ ...filter, ...next }, currentMonth)}`, {
      scroll: false,
    });

  // The search waits 300 ms after the last key.
  useEffect(() => {
    if (search === filter.q) return;
    const timer = setTimeout(() => update({ q: search.trim() }), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the typed text starts a search
  }, [search]);

  const apiType =
    filter.type === "ausgaben" ? "EXPENSE" : filter.type === "einnahmen" ? "INCOME" : undefined;
  const list = useInfiniteQuery({
    queryKey: ["transactions", filter.month, filter.categoryId, apiType, filter.q],
    queryFn: ({ pageParam, signal }) =>
      request<TransactionList>("/api/transactions", {
        signal,
        query: {
          month: filter.month,
          categoryId: filter.categoryId || undefined,
          type: apiType,
          q: filter.q || undefined,
          cursor: pageParam,
          limit: 50,
        },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const summary = useQuery({
    queryKey: ["summary", filter.month],
    queryFn: () =>
      request<TransactionSummary>("/api/transactions/summary", { query: { month: filter.month } }),
    enabled: filter.month !== null,
  });

  // Loads the next page when the end of the list comes into view.
  useEffect(() => {
    const element = sentinel.current;
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && list.hasNextPage && !list.isFetchingNextPage)
        void list.fetchNextPage();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [list]);

  const rows = (list.data?.pages.flatMap((page) => page.items) ?? []).filter(
    (row) => !filter.flagged || row.flagged,
  );

  const remove = useMutation({
    mutationFn: (row: Transaction) => request(`/api/transactions/${row.id}`, { method: "DELETE" }),
    onSuccess: (_, row) => {
      invalidateBookings(client);
      setDeleting(null);
      toast("Buchung gelöscht", "success", {
        duration: 5000,
        action: {
          label: "Rückgängig",
          onClick: () =>
            void request("/api/transactions", {
              method: "POST",
              body: {
                type: row.type,
                amountCents: row.amountCents,
                date: row.date,
                description: row.description,
                categoryId: row.category.id,
                note: row.note,
              },
            })
              .then(() => {
                invalidateBookings(client);
                toast("Buchung wiederhergestellt");
              })
              .catch((error: unknown) => toast(messageOf(error), "error")),
        },
      });
    },
    onError: (error) => toast(messageOf(error), "error"),
  });

  const monthLabel = filter.month ? germanMonth(filter.month) : "Alle Monate";

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-6 sm:px-8 md:py-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-text-2">{monthLabel}</p>
          <h1 className="mt-1 text-[clamp(2rem,4vw,3.25rem)] leading-none">Buchungen</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            loading={exporting}
            loadingLabel="Wird erstellt …"
            onClick={async () => {
              setExporting(true);
              try {
                await downloadCsv();
              } catch {
                toast("Der Export hat nicht geklappt. Bitte versuche es noch einmal.", "error");
              } finally {
                setExporting(false);
              }
            }}
          >
            CSV exportieren
          </Button>
          <Link href="/erfassen" className={cn(buttonClasses("primary"), "max-md:hidden")}>
            <Icon name="plus" size={16} strokeWidth={2.6} />
            Buchung erfassen
          </Link>
        </div>
      </header>

      <AnomalyNotice onReview={() => update({ flagged: true })} />

      {filter.month && summary.data && summary.data.count > 0 && (
        <DailyColumns summary={summary.data} month={filter.month} />
      )}

      <section
        aria-label="Filter"
        className="grid gap-4 rounded-panel border border-line bg-panel p-5 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <Field label="Suche">
          <Input
            type="search"
            placeholder="Beschreibung, Betrag oder Notiz"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </Field>
        <Field label="Monat">
          <Select
            value={filter.month ?? "alle"}
            onChange={(event) =>
              update({ month: event.target.value === "alle" ? null : event.target.value })
            }
          >
            {recentMonths(currentMonth).map((month) => (
              <option key={month.value} value={month.value}>
                {month.label}
              </option>
            ))}
            <option value="alle">Alle Monate</option>
          </Select>
        </Field>
        <Field label="Kategorie">
          <Select
            value={filter.categoryId}
            onChange={(event) => update({ categoryId: event.target.value })}
          >
            <option value="">Alle Kategorien</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid content-start gap-1.5">
          <span className="text-sm font-medium text-text-2">Typ</span>
          <Segmented
            label="Typ"
            value={filter.type}
            onChange={(type) => update({ type })}
            options={[
              { value: "alle", label: "Alle" },
              { value: "ausgaben", label: "Ausgaben" },
              { value: "einnahmen", label: "Einnahmen" },
            ]}
          />
        </div>
      </section>

      {filter.flagged && (
        <p className="flex flex-wrap items-center gap-3 text-sm text-text-2">
          Es werden nur die markierten Buchungen gezeigt.
          <button
            type="button"
            className="font-medium text-ok underline underline-offset-4"
            onClick={() => update({ flagged: false })}
          >
            Alle zeigen
          </button>
        </p>
      )}

      {filter.month && summary.data && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 px-1 text-sm text-text-2">
          <span>
            <strong className="fig text-text">{summary.data.count}</strong> Buchungen
          </span>
          <span>
            Einnahmen{" "}
            <strong className="fig text-data-2">+{formatEUR(summary.data.incomeCents)}</strong>
          </span>
          <span>
            Ausgaben{" "}
            <strong className="fig text-text">−{formatEUR(summary.data.expenseCents)}</strong>
          </span>
          <span>
            Saldo{" "}
            <strong className="fig text-text">
              {summary.data.balanceCents >= 0 ? "+" : "−"}
              {formatEUR(Math.abs(summary.data.balanceCents))}
            </strong>
          </span>
        </div>
      )}

      <section
        aria-label="Liste der Buchungen"
        className="rounded-panel border border-line bg-panel"
      >
        {list.isPending ? (
          <div aria-busy="true" className="grid gap-2 p-5">
            {[0, 1, 2, 3, 4].map((index) => (
              <div
                key={index}
                className="h-11 animate-pulse rounded-cell bg-raised/60 motion-reduce:animate-none"
              />
            ))}
          </div>
        ) : list.isError ? (
          <p role="alert" className="p-5 text-sm text-error">
            {messageOf(list.error)}
          </p>
        ) : rows.length === 0 ? (
          <div className="grid justify-items-start gap-3 p-6">
            <p className="text-text-2">
              {filter.q || filter.categoryId || filter.type !== "alle" || filter.flagged
                ? "Keine Buchungen passen zu diesen Filtern."
                : "Noch keine Buchungen in diesem Zeitraum."}
            </p>
            <Link href="/erfassen" className={buttonClasses("secondary")}>
              Buchung erfassen
            </Link>
          </div>
        ) : (
          <>
            <div className="relative overflow-x-auto max-md:hidden">
              <table className="w-full min-w-[640px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="text-[12.5px] text-muted">
                    <th scope="col" className="w-2 py-3 pl-5">
                      <span className="sr-only">Markierung</span>
                    </th>
                    <th scope="col" className="py-3 pr-3 font-medium">
                      Datum
                    </th>
                    <th scope="col" className="py-3 pr-3 font-medium">
                      Beschreibung
                    </th>
                    <th scope="col" className="py-3 pr-3 font-medium">
                      Kategorie
                    </th>
                    <th scope="col" className="py-3 pr-3 text-right font-medium">
                      Betrag
                    </th>
                    <th scope="col" className="py-3 pr-4">
                      <span className="sr-only">Aktionen</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {rows.map((row) => (
                      <motion.tr
                        key={row.id}
                        layout
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className={cn("border-t border-line", row.flagged && "bg-warn/5")}
                      >
                        <td className="py-2.5 pl-5">
                          {row.flagged && (
                            <span
                              aria-hidden="true"
                              className="block h-7 w-1 rounded-full bg-warn"
                            />
                          )}
                        </td>
                        <td className="fig py-2.5 pr-3 text-muted">{germanDay(row.date)}</td>
                        <td className="py-2.5 pr-3">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{row.description}</span>
                            {row.isRecurring && <Mark>monatlich</Mark>}
                            {row.hasReceipt && <Mark>Beleg</Mark>}
                            {row.flagged && <Mark tone="warn">auffällig</Mark>}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-text-2">
                          <span className="inline-flex items-center gap-2">
                            <CategorySwatch color={row.category.color} />
                            {row.category.name}
                          </span>
                        </td>
                        <td
                          className={cn(
                            "fig py-2.5 pr-3 text-right font-semibold",
                            row.type === "INCOME" && "text-data-2",
                          )}
                        >
                          {row.type === "INCOME" ? "+" : "−"}
                          {formatEUR(row.amountCents)}
                        </td>
                        <td className="py-1 pr-3">
                          <span className="flex justify-end">
                            <IconButton
                              icon="edit"
                              aria-label={`${row.description} bearbeiten`}
                              onClick={() => setEditing(row)}
                            />
                            <IconButton
                              icon="trash"
                              aria-label={`${row.description} löschen`}
                              onClick={() => setDeleting(row)}
                            />
                          </span>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line md:hidden">
              <AnimatePresence initial={false}>
                {rows.map((row) => (
                  <motion.li
                    key={row.id}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className={cn(
                      "flex items-center gap-3 py-3 pr-1 pl-4",
                      row.flagged && "bg-warn/5",
                    )}
                  >
                    <CategorySwatch color={row.category.color} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{row.description}</p>
                      <p className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
                        <span className="fig">{germanDay(row.date)}</span>
                        <span>· {row.category.name}</span>
                        {row.isRecurring && <Mark>monatlich</Mark>}
                        {row.hasReceipt && <Mark>Beleg</Mark>}
                        {row.flagged && <Mark tone="warn">auffällig</Mark>}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "fig shrink-0 font-semibold",
                        row.type === "INCOME" && "text-data-2",
                      )}
                    >
                      {row.type === "INCOME" ? "+" : "−"}
                      {formatEUR(row.amountCents)}
                    </span>
                    <span className="flex shrink-0">
                      <IconButton
                        icon="edit"
                        aria-label={`${row.description} bearbeiten`}
                        onClick={() => setEditing(row)}
                      />
                      <IconButton
                        icon="trash"
                        aria-label={`${row.description} löschen`}
                        onClick={() => setDeleting(row)}
                      />
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </>
        )}
        <div ref={sentinel} />
        {list.hasNextPage && (
          <div className="border-t border-line p-4 text-center">
            <Button
              variant="quiet"
              loading={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              Weitere Buchungen laden
            </Button>
          </div>
        )}
      </section>

      {editing && (
        <EditTransactionDialog
          transaction={editing}
          categories={categories}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <Dialog
          open
          onClose={() => setDeleting(null)}
          title="Buchung löschen?"
          description={`„${deleting.description}“ über ${formatShortEUR(deleting.amountCents)} vom ${germanDay(deleting.date)}.`}
        >
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Abbrechen
            </Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() => remove.mutate(deleting)}
            >
              Löschen
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
