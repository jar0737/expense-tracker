"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { formatEUR, parseEUR } from "@/lib/money";
import { controlClasses, useField } from "./Field";

/** "64,30" for 6430: the German amount without the euro sign. */
export function centsToInput(cents: number | null): string {
  return cents === null ? "" : formatEUR(cents).replace(/\s*€$/u, "");
}

/** Cents for an input, null for an empty one, undefined when it is no valid amount. */
export function inputToCents(text: string): number | null | undefined {
  if (text.trim() === "") return null;
  try {
    return parseEUR(text);
  } catch {
    return undefined;
  }
}

export interface MoneyInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type" | "defaultValue"
> {
  /** Amount in cents; null while the field is empty. */
  value: number | null;
  /** Called with cents, null for empty, or undefined while the text is no valid amount. */
  onValueChange: (cents: number | null | undefined) => void;
}

export function MoneyInput({
  value,
  onValueChange,
  className,
  onBlur,
  onFocus,
  id,
  ...props
}: MoneyInputProps) {
  const field = useField();
  const [text, setText] = useState(() => centsToInput(value));
  const input = useRef<HTMLInputElement>(null);

  // Values set from outside (a template, a reset) show up unless the user is typing.
  useEffect(() => {
    // The focus is read from the document: an autofocus before hydration fires no onFocus.
    const focused = input.current !== null && document.activeElement === input.current;
    if (!focused && inputToCents(text) !== value) setText(centsToInput(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only outside changes of value matter
  }, [value]);

  return (
    <div className="relative">
      <input
        ref={input}
        id={id ?? field.id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-describedby={field.describedBy}
        aria-invalid={field.invalid || undefined}
        className={cn(controlClasses, "fig pr-9 text-right", className)}
        value={text}
        onFocus={onFocus}
        onChange={(event) => {
          setText(event.target.value);
          onValueChange(inputToCents(event.target.value));
        }}
        onBlur={(event) => {
          const cents = inputToCents(text);
          if (typeof cents === "number") setText(centsToInput(cents));
          onBlur?.(event);
        }}
        {...props}
      />
      <span
        aria-hidden="true"
        className="fig pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted"
      >
        €
      </span>
    </div>
  );
}
