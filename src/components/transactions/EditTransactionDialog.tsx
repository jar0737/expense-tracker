"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/Dialog";
import { Field, focusFirstInvalid, Input, Select, Textarea } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import {
  ApiError,
  messageOf,
  request,
  type Category,
  type Transaction,
  type TransactionUpdated,
} from "@/lib/api/client";
import { invalidateBookings } from "./shared";

/** Changing a booking: type, amount, date, description, category and note. */
export function EditTransactionDialog({
  transaction,
  categories,
  onClose,
}: {
  transaction: Transaction;
  categories: Category[];
  onClose: () => void;
}) {
  const client = useQueryClient();
  const toast = useToast();
  const form = useRef<HTMLFormElement>(null);
  const [type, setType] = useState<"EXPENSE" | "INCOME">(transaction.type);
  const [amount, setAmount] = useState<number | null | undefined>(transaction.amountCents);
  const [date, setDate] = useState(transaction.date);
  const [description, setDescription] = useState(transaction.description);
  const [categoryId, setCategoryId] = useState(transaction.category.id);
  const [note, setNote] = useState(transaction.note ?? "");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  const choices = categories.filter((category) => category.kind === type);

  const save = useMutation({
    mutationFn: () =>
      request<TransactionUpdated>(`/api/transactions/${transaction.id}`, {
        method: "PATCH",
        body: {
          type,
          amountCents: amount,
          date,
          description: description.trim(),
          categoryId,
          note: note.trim() || null,
        },
      }),
    onSuccess: (result) => {
      invalidateBookings(client);
      toast(
        result.warning === "MONTH_CLOSED"
          ? "Gespeichert. Der Monat war schon abgeschlossen."
          : "Buchung gespeichert",
      );
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
        setErrors({
          amount: error.fieldMessage("amountCents"),
          date: error.fieldMessage("date"),
          description: error.fieldMessage("description"),
          form: error.message,
        });
        focusFirstInvalid(form.current);
        return;
      }
      setErrors({ form: messageOf(error) });
    },
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      amount: typeof amount === "number" && amount > 0 ? undefined : "Bitte gib einen Betrag ein.",
      description: description.trim() ? undefined : "Bitte beschreibe die Buchung.",
      category: choices.some((category) => category.id === categoryId)
        ? undefined
        : "Bitte wähle eine Kategorie.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) {
      focusFirstInvalid(form.current);
      return;
    }
    save.mutate();
  };

  return (
    <Dialog open onClose={onClose} title="Buchung bearbeiten">
      <form ref={form} noValidate onSubmit={onSubmit} className="grid gap-4">
        <Segmented
          label="Art der Buchung"
          value={type}
          onChange={(value) => {
            setType(value);
            setCategoryId(categories.find((category) => category.kind === value)?.id ?? "");
          }}
          options={[
            { value: "EXPENSE", label: "Ausgabe" },
            { value: "INCOME", label: "Einnahme" },
          ]}
        />
        <Field label="Betrag" error={errors.amount}>
          <MoneyInput value={amount ?? null} onValueChange={setAmount} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Datum" error={errors.date}>
            <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
          <Field label="Kategorie" error={errors.category}>
            <Select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              {choices.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Beschreibung" error={errors.description}>
          <Input value={description} onChange={(event) => setDescription(event.target.value)} />
        </Field>
        <Field label="Notiz, optional">
          <Textarea value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {errors.form && (
          <p role="alert" className="text-sm text-error">
            {errors.form}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Abbrechen
          </Button>
          <Button type="submit" loading={save.isPending} loadingLabel="Wird gespeichert …">
            Speichern
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
