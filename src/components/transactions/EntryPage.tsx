"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/controls";
import { CategorySwatch } from "@/components/ui/display";
import { Field, focusFirstInvalid, Input, Select, Textarea } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import {
  ApiError,
  messageOf,
  request,
  type Alert,
  type BudgetMonth,
  type Category,
  type TemplateList,
  type TransactionWritten,
} from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { germanDay } from "@/lib/dates";
import { formatEUR } from "@/lib/money";
import { BulkEntry } from "./BulkEntry";
import { impactOf } from "./impact";
import { FREQUENCIES, invalidateBookings, type Frequency } from "./shared";
import { receiptProblem, uploadReceipt } from "./upload";

type Kind = "EXPENSE" | "INCOME";

function ImpactPanel({
  kind,
  category,
  amount,
  month,
}: {
  kind: Kind;
  category?: Category;
  amount: number;
  month: string;
}) {
  const budgets = useQuery({
    queryKey: ["budgets", month],
    queryFn: () => request<BudgetMonth>(`/api/budgets/${month}`),
    enabled: kind === "EXPENSE",
  });
  const row = budgets.data?.categories.find((item) => item.id === category?.id);
  const impact = row ? impactOf(row.spentCents, row.budgetCents, amount) : null;
  const scale = impact ? Math.max(impact.budgetCents, impact.afterCents, 1) : 1;
  const pctOf = (cents: number) => `${(cents / scale) * 100}%`;

  return (
    <section
      aria-labelledby="impact-title"
      className="grid gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
    >
      <h2 id="impact-title" className="text-[15px] font-bold tracking-[-0.01em]">
        Auswirkung auf {kind === "INCOME" ? "deinen Saldo" : (category?.name ?? "das Budget")}
      </h2>
      {kind === "INCOME" ? (
        <p className="text-[14.5px] text-text-2">
          Einnahmen erhöhen deinen Saldo. Dein Budget bleibt unverändert.
        </p>
      ) : !category ? (
        <p className="text-[14.5px] text-text-2">
          Wähle eine Kategorie, dann siehst du hier, wie viel vom Budget danach übrig ist.
        </p>
      ) : !impact || impact.budgetCents === 0 ? (
        <p className="text-[14.5px] text-text-2">
          Für {category.name} gibt es in diesem Monat kein Budget.
        </p>
      ) : (
        <>
          <div
            role="img"
            aria-label={`${category.name}: bisher ${formatEUR(impact.spentCents)}, mit dieser Buchung ${formatEUR(impact.afterCents)} von ${formatEUR(impact.budgetCents)}, also ${impact.pct} Prozent.`}
            className="relative h-4 overflow-hidden rounded-full bg-raised"
          >
            <motion.div
              className="absolute inset-y-0 left-0 bg-data-1"
              animate={{ width: pctOf(Math.min(impact.spentCents, impact.budgetCents)) }}
              transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }}
            />
            <motion.div
              className={cn(
                "absolute inset-y-0",
                impact.overCents > 0 ? "bg-over" : "bg-data-1/50",
              )}
              animate={{
                left: pctOf(Math.min(impact.spentCents, impact.budgetCents)),
                width: pctOf(impact.afterCents - Math.min(impact.spentCents, impact.budgetCents)),
              }}
              transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-y-0 w-0.5 bg-text"
              style={{ left: pctOf(impact.budgetCents) }}
            />
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[14px]">
            <dt className="text-text-2">Bisher ausgegeben</dt>
            <dd className="fig text-right">{formatEUR(impact.spentCents)}</dd>
            <dt className="text-text-2">Diese Buchung</dt>
            <dd className="fig text-right">+{formatEUR(impact.newCents)}</dd>
            <dt className="text-text-2">Budget</dt>
            <dd className="fig text-right">{formatEUR(impact.budgetCents)}</dd>
            <dt className="font-semibold">Danach</dt>
            <dd className={cn("fig text-right font-semibold", impact.overCents > 0 && "text-over")}>
              {formatEUR(impact.afterCents)} ({impact.pct} %)
            </dd>
          </dl>
          {impact.overCents > 0 && (
            <p className="text-sm text-over">
              Liegt dann {formatEUR(impact.overCents)} über dem Budget.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function ReceiptPanel({
  file,
  progress,
  error,
  onPick,
}: {
  file: File | null;
  progress: number | null;
  error?: string;
  onPick: (file: File | null) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <section
      aria-labelledby="receipt-title"
      className="grid gap-3 rounded-panel border border-line bg-panel p-5 sm:p-6"
    >
      <h2 id="receipt-title" className="text-[15px] font-bold tracking-[-0.01em]">
        Beleg scannen
      </h2>
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          onPick(event.dataTransfer.files[0] ?? null);
        }}
        className={cn(
          "grid cursor-pointer justify-items-center gap-1 rounded-control border border-dashed px-4 py-6 text-center transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus",
          over ? "border-primary bg-raised" : "border-line-strong hover:bg-raised/60",
        )}
      >
        <Icon name="upload" size={22} className="text-text-2" />
        <span className="font-medium">Foto oder PDF hier ablegen</span>
        <span className="text-[13px] text-muted">oder klicken zum Hochladen, bis 10 MB</span>
        <input
          type="file"
          accept="image/*,application/pdf"
          capture="environment"
          aria-label="Beleg auswählen"
          className="sr-only"
          onChange={(event) => onPick(event.target.files?.[0] ?? null)}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}
      {file && !error && (
        <div className="grid gap-2 rounded-control border border-line p-3 text-[14px]">
          <div className="flex items-center justify-between gap-3">
            <span className="truncate font-medium">{file.name}</span>
            <button
              type="button"
              className="text-sm text-text-2 underline underline-offset-4"
              onClick={() => onPick(null)}
            >
              Entfernen
            </button>
          </div>
          {progress === null ? (
            <span className="text-[13px] text-muted">
              Wird beim Speichern mit der Buchung verknüpft.
            </span>
          ) : (
            <div
              role="progressbar"
              aria-label="Beleg wird hochgeladen"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 overflow-hidden rounded-full bg-raised"
            >
              <div
                className="h-full bg-primary transition-[width]"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function EntryPage({ categories, today }: { categories: Category[]; today: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const toast = useToast();
  const form = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<Kind>("EXPENSE");
  const [amount, setAmount] = useState<number | null | undefined>(null);
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState(today);
  const [description, setDescription] = useState("");
  const [frequency, setFrequency] = useState<Frequency | "">("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string>();
  const [progress, setProgress] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [alerts, setAlerts] = useState<Alert[]>([]);

  const choices = categories.filter((category) => category.kind === kind);
  const category = choices.find((item) => item.id === categoryId);
  const month = date.slice(0, 7);

  const templates = useQuery({
    queryKey: ["templates"],
    queryFn: () => request<TemplateList>("/api/templates"),
  });

  // The amount is the first decimal field of the form.
  // A new amount from outside (reset, template) remounts the field and then focuses it,
  // after React has committed the value.
  const [amountKey, setAmountKey] = useState(0);
  const focusAmount = () => setAmountKey((key) => key + 1);
  useEffect(() => {
    if (amountKey === 0) return;
    form.current?.querySelector<HTMLInputElement>("input[inputmode='decimal']")?.focus();
  }, [amountKey]);

  const reset = () => {
    setAmount(null);
    setDescription("");
    setNote("");
    setFrequency("");
    setFile(null);
    setProgress(null);
    setErrors({});
    focusAmount();
  };

  const save = useMutation({
    mutationFn: async (more: boolean) => {
      const result = await request<TransactionWritten>("/api/transactions", {
        method: "POST",
        body: {
          type: kind,
          amountCents: amount,
          date,
          description: description.trim(),
          categoryId,
          note: note.trim() || undefined,
          recurring: frequency ? { frequency } : undefined,
        },
      });
      if (file) {
        setProgress(0);
        try {
          await uploadReceipt(file, result.transaction.id, setProgress);
        } catch (error) {
          toast(`Gespeichert, aber der Beleg fehlt: ${messageOf(error)}`, "error");
        }
      }
      return { result, more };
    },
    onSuccess: ({ result, more }) => {
      invalidateBookings(client);
      setAlerts(result.alerts);
      const after = result.budgetImpact;
      toast(
        after && after.budgetCents > 0
          ? `Gespeichert. ${category?.name ?? "Budget"} steht bei ${after.utilizationPct} %.`
          : "Buchung gespeichert",
      );
      if (more) reset();
      else if (result.alerts.length === 0) router.push("/buchungen");
      else setProgress(null);
    },
    onError: (error) => {
      setProgress(null);
      if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
        setErrors({
          amount: error.fieldMessage("amountCents"),
          date: error.fieldMessage("date"),
          description: error.fieldMessage("description"),
          category: error.fieldMessage("categoryId"),
          form: error.message,
        });
        focusFirstInvalid(form.current);
        return;
      }
      setErrors({ form: messageOf(error) });
    },
  });

  const saveTemplate = useMutation({
    mutationFn: () =>
      request("/api/templates", {
        method: "POST",
        body: {
          name: description.trim(),
          type: kind,
          amountCents: amount,
          categoryId,
          description: description.trim(),
        },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["templates"] });
      toast("Vorlage gespeichert");
    },
    onError: (error) => toast(messageOf(error), "error"),
  });

  const validate = () => {
    const next = {
      amount:
        typeof amount === "number" && amount > 0
          ? undefined
          : "Bitte gib einen Betrag ein, zum Beispiel 24,50.",
      category: category ? undefined : "Bitte wähle eine Kategorie.",
      description: description.trim() ? undefined : "Bitte beschreibe die Buchung kurz.",
      date: date ? undefined : "Bitte wähle ein Datum.",
    };
    setErrors(next);
    return !Object.values(next).some(Boolean);
  };

  const submit = (more: boolean) => (event?: FormEvent) => {
    event?.preventDefault();
    setAlerts([]);
    if (!validate()) {
      focusFirstInvalid(form.current);
      return;
    }
    save.mutate(more);
  };

  const pickFile = (next: File | null) => {
    setFileError(next ? (receiptProblem(next) ?? undefined) : undefined);
    setFile(next);
    setProgress(null);
  };

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-6 pb-32 sm:px-8 md:py-7 md:pb-10">
      <header>
        <p className="text-sm text-text-2">Ausgabe oder Einnahme nachtragen</p>
        <h1 className="mt-1 text-[clamp(2rem,4vw,3.25rem)] leading-none">Buchung erfassen</h1>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <form
          ref={form}
          noValidate
          aria-label="Neue Buchung"
          onSubmit={submit(false)}
          className="grid gap-5 rounded-panel border border-line bg-panel p-5 sm:p-7"
        >
          <Segmented
            label="Art der Buchung"
            value={kind}
            onChange={(value) => {
              setKind(value);
              setCategoryId("");
            }}
            options={[
              { value: "EXPENSE", label: "Ausgabe" },
              { value: "INCOME", label: "Einnahme" },
            ]}
          />
          <Field label="Betrag" error={errors.amount}>
            <MoneyInput
              key={amountKey}
              autoFocus
              value={amount ?? null}
              onValueChange={setAmount}
              placeholder="0,00"
              className="h-16 text-[2rem] font-semibold"
            />
          </Field>
          <div
            role="radiogroup"
            aria-label="Kategorie"
            aria-invalid={Boolean(errors.category) || undefined}
            className="grid gap-2"
          >
            <span className="text-sm font-medium text-text-2">Kategorie</span>
            <div className="flex flex-wrap gap-2">
              {choices.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={item.id === categoryId}
                  onClick={() => setCategoryId(item.id)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-[14.5px] font-medium transition-colors",
                    item.id === categoryId
                      ? "border-primary bg-primary/12 text-text"
                      : "border-line-strong text-text-2 hover:bg-raised",
                  )}
                >
                  <CategorySwatch color={item.color} />
                  {item.name}
                </button>
              ))}
            </div>
            {errors.category && <p className="text-sm text-error">{errors.category}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Field label="Datum" error={errors.date}>
              <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </Field>
            <Field label="Beschreibung" error={errors.description}>
              <Input
                placeholder="z. B. Kinokarten"
                maxLength={120}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>
          </div>
          <div className="grid gap-2">
            <Field label="Wiederholung">
              <Select
                value={frequency}
                onChange={(event) => setFrequency(event.target.value as Frequency | "")}
              >
                {FREQUENCIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
            {frequency && (
              <span className="flex items-center gap-2 text-[13px] text-text-2">
                <Icon name="repeat" size={14} />
                Wird {FREQUENCIES.find(
                  (item) => item.value === frequency,
                )!.label.toLowerCase()}{" "}
                automatisch gebucht, zuerst am {germanDay(date)}.
              </span>
            )}
          </div>
          <Field label="Notiz, optional">
            <Textarea
              rows={2}
              placeholder="Wofür war das?"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>

          {errors.form && (
            <p role="alert" className="text-sm text-error">
              {errors.form}
            </p>
          )}
          {alerts.length > 0 && (
            <div role="status" className="grid gap-2 rounded-control border border-warn/40 p-4">
              {alerts.map((alert) => (
                <p key={alert.id} className="flex items-start gap-2 text-[14.5px]">
                  <Icon name="warn" size={18} className="mt-0.5 shrink-0 text-warn" />
                  {alert.message}
                </p>
              ))}
              <Link
                href="/buchungen"
                className="text-sm font-medium text-ok underline underline-offset-4"
              >
                Zu den Buchungen
              </Link>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(64px+max(10px,env(safe-area-inset-bottom)))] max-md:z-30 max-md:flex-nowrap max-md:border-t max-md:border-line max-md:bg-glass max-md:px-4 max-md:py-3 max-md:backdrop-blur-[16px]">
            <Link href="/uebersicht" className={cn(buttonClasses("quiet"), "max-md:hidden")}>
              Abbrechen
            </Link>
            <Button
              variant="secondary"
              className="max-md:flex-1"
              loading={save.isPending && save.variables === true}
              onClick={() => submit(true)()}
            >
              <span className="md:hidden">Weitere</span>
              <span className="max-md:hidden">Speichern und weitere erfassen</span>
            </Button>
            <Button
              type="submit"
              className="max-md:flex-[2]"
              loading={save.isPending && save.variables === false}
              loadingLabel="Wird gespeichert …"
            >
              Speichern
            </Button>
          </div>
        </form>

        <div className="grid gap-6">
          <ImpactPanel
            kind={kind}
            category={category}
            amount={typeof amount === "number" ? amount : 0}
            month={month}
          />
          <ReceiptPanel file={file} progress={progress} error={fileError} onPick={pickFile} />
        </div>
      </div>

      <section
        aria-labelledby="templates-title"
        className="grid gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="templates-title" className="text-[15px] font-bold tracking-[-0.01em]">
              Vorlagen
            </h2>
            <p className="text-[13.5px] text-text-2">
              Häufige Buchungen mit einem Klick übernehmen
            </p>
          </div>
          <Button
            variant="secondary"
            loading={saveTemplate.isPending}
            onClick={() => {
              if (validate()) saveTemplate.mutate();
              else focusFirstInvalid(form.current);
            }}
          >
            Aktuelle Eingabe als Vorlage speichern
          </Button>
        </div>
        {templates.data && templates.data.items.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {templates.data.items.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => {
                  setKind(template.type);
                  setAmount(template.amountCents);
                  setCategoryId(template.category.id);
                  setDescription(template.description);
                  setErrors({});
                  focusAmount();
                }}
                className="grid gap-2 rounded-control border border-line p-4 text-left transition-colors hover:border-line-strong hover:bg-raised"
              >
                {/* The name starts with the visible text (WCAG 2.5.3, label in name). */}
                <span className="sr-only">Vorlage übernehmen: </span>
                <span className="inline-flex items-center gap-2 text-[12.5px] text-text-2">
                  <CategorySwatch color={template.category.color} />
                  {template.category.name}
                </span>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">{template.name}</span>
                  <span className="fig text-text-2">{formatEUR(template.amountCents)}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-[14px] text-text-2">
            {templates.isPending
              ? "Vorlagen werden geladen …"
              : "Noch keine Vorlagen. Fülle das Formular aus und speichere es als Vorlage."}
          </p>
        )}
      </section>

      <div className="max-md:hidden">
        <BulkEntry categories={categories} today={today} />
      </div>
    </div>
  );
}
