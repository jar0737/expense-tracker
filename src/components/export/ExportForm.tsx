"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";

type Format = "pdf" | "csv";

interface Choice {
  forecast: boolean;
  budgets: boolean;
  transactions: boolean;
  goals: boolean;
}

const OPTIONS: { key: keyof Choice; label: string }[] = [
  { key: "forecast", label: "Prognose" },
  { key: "budgets", label: "Budgets und Auslastung" },
  { key: "transactions", label: "Buchungen" },
  { key: "goals", label: "Sparziele" },
];

/** Asks the server for the file and hands it to the browser as a download. */
async function download(format: Format, choice: Choice, forecastMonths: 3 | 6 | 12) {
  const response = await fetch("/api/export", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      format,
      include: {
        forecastMonths: choice.forecast ? forecastMonths : null,
        budgets: choice.budgets,
        transactions: choice.transactions,
        goals: choice.goals,
      },
    }),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(
      payload?.error?.message ?? "Der Export hat nicht geklappt. Bitte versuche es noch einmal.",
    );
  }
  const name =
    /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ??
    `finanzuebersicht.${format}`;
  const url = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}

/** Contents by checkbox, format PDF or CSV, progress while the file is made. */
export function ExportForm({
  forecastMonths = 6,
  onDone,
}: {
  forecastMonths?: 3 | 6 | 12;
  onDone?: () => void;
}) {
  const toast = useToast();
  const [format, setFormat] = useState<Format>("pdf");
  const [choice, setChoice] = useState<Choice>({
    forecast: true,
    budgets: true,
    transactions: false,
    goals: true,
  });
  const [state, setState] = useState<"idle" | "busy">("idle");
  const [error, setError] = useState<string>();
  const nothing = !Object.values(choice).some(Boolean);

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (nothing) return setError("Bitte wähle mindestens einen Inhalt.");
        setError(undefined);
        setState("busy");
        try {
          const name = await download(format, choice, forecastMonths);
          toast(`${name} wurde heruntergeladen`);
          onDone?.();
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : "Der Export hat nicht geklappt.");
        } finally {
          setState("idle");
        }
      }}
    >
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium text-text-2">Inhalt</legend>
        {OPTIONS.map((option) => (
          <label
            key={option.key}
            className="flex min-h-11 cursor-pointer items-center gap-3 text-[14.5px]"
          >
            <input
              type="checkbox"
              className="size-5 accent-[var(--color-primary)]"
              checked={choice[option.key]}
              onChange={(event) =>
                setChoice((current) => ({ ...current, [option.key]: event.target.checked }))
              }
            />
            {option.label}
            {option.key === "forecast" && (
              <span className="text-muted">({forecastMonths} Monate)</span>
            )}
          </label>
        ))}
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium text-text-2">Format</legend>
        <div className="flex flex-wrap gap-2">
          {(["pdf", "csv"] as const).map((value) => (
            <label
              key={value}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-4 text-[14.5px] font-medium focus-within:outline-2 focus-within:outline-focus",
                format === value ? "border-primary bg-primary/12" : "border-line-strong",
              )}
            >
              <input
                type="radio"
                name="export-format"
                value={value}
                className="sr-only"
                checked={format === value}
                onChange={() => setFormat(value)}
              />
              {value === "pdf" ? "PDF" : "CSV für Excel"}
            </label>
          ))}
        </div>
      </fieldset>
      {state === "busy" && (
        <div role="status" className="grid gap-2 text-sm text-text-2">
          Die Datei wird erstellt …
          <div className="h-1.5 overflow-hidden rounded-full bg-raised">
            <div className="h-full w-1/3 animate-[export-progress_1.2s_ease-in-out_infinite] rounded-full bg-primary motion-reduce:w-full motion-reduce:animate-none" />
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" loading={state === "busy"} loadingLabel="Wird erstellt …">
          Herunterladen
        </Button>
      </div>
    </form>
  );
}

export function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Übersicht exportieren"
      description="Eine kompakte Finanzübersicht, zum Beispiel als Nachweis für eine Kreditanfrage."
    >
      <ExportForm onDone={onClose} />
    </Dialog>
  );
}

/** A button that opens the export dialog, for the overview and the bookings. */
export function ExportButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" className={className} onClick={() => setOpen(true)}>
        Exportieren
      </Button>
      <ExportDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
