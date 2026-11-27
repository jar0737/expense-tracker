"use client";

import {
  createContext,
  forwardRef,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";

interface FieldContext {
  id: string;
  describedBy?: string;
  invalid: boolean;
}

const FieldContext = createContext<FieldContext | null>(null);

/** The ids and error state an input inside a Field takes over. */
export function useField(): Partial<FieldContext> {
  return useContext(FieldContext) ?? {};
}

export interface FieldProps {
  label: ReactNode;
  /** Shown under the input; replaced by the error when there is one. */
  hint?: ReactNode;
  error?: string | null;
  /**
   * Something next to the label, such as „Passwort vergessen?“. It sits next to the label on
   * screen but after the input in the tab order, so Tab goes from field to field.
   */
  aside?: ReactNode;
  /** Marks the input invalid without an error line, when the hint itself shows the problem. */
  invalid?: boolean;
  className?: string;
  children: ReactNode;
}

export function Field({ label, hint, error, aside, invalid, className, children }: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error || hint;
  return (
    <FieldContext.Provider
      value={{
        id,
        describedBy: message ? messageId : undefined,
        invalid: Boolean(error) || Boolean(invalid),
      }}
    >
      <div
        className={cn(
          "grid min-w-0 grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 [grid-template-areas:'label_aside'_'control_control'_'message_message']",
          className,
        )}
      >
        <label htmlFor={id} className="self-end text-sm font-medium text-text-2 [grid-area:label]">
          {label}
        </label>
        <div className="min-w-0 [grid-area:control]">{children}</div>
        {aside && <div className="self-end text-sm [grid-area:aside]">{aside}</div>}
        {message && (
          <div
            id={messageId}
            className={cn(
              "flex items-start gap-1.5 text-[13px] [grid-area:message]",
              error ? "text-error" : "text-muted",
            )}
          >
            {error && <Icon name="warn" size={15} className="mt-0.5 shrink-0" />}
            <div className="min-w-0 flex-1">{message}</div>
          </div>
        )}
      </div>
    </FieldContext.Provider>
  );
}

/** Puts the focus on the first invalid input of a form, so its error is read out. */
export function focusFirstInvalid(form: HTMLFormElement | null) {
  requestAnimationFrame(() => {
    form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}

export const controlClasses = cn(
  "w-full min-h-12 rounded-input border border-line-strong bg-bg px-3.5 text-[15px] text-text",
  "placeholder:text-muted transition-colors duration-150 hover:border-text-2",
  "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus",
  "aria-[invalid=true]:border-error disabled:cursor-not-allowed disabled:opacity-50",
);

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, id, ...props }, ref) {
    const field = useField();
    return (
      <input
        ref={ref}
        id={id ?? field.id}
        aria-describedby={field.describedBy}
        aria-invalid={field.invalid || undefined}
        className={cn(controlClasses, className)}
        {...props}
      />
    );
  },
);

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, id, ...props }, ref) {
  const field = useField();
  return (
    <textarea
      ref={ref}
      id={id ?? field.id}
      aria-describedby={field.describedBy}
      aria-invalid={field.invalid || undefined}
      className={cn(controlClasses, "min-h-28 py-3 leading-relaxed", className)}
      {...props}
    />
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, id, children, ...props }, ref) {
    const field = useField();
    return (
      <div className="relative">
        <select
          ref={ref}
          id={id ?? field.id}
          aria-describedby={field.describedBy}
          aria-invalid={field.invalid || undefined}
          className={cn(controlClasses, "appearance-none pr-10", className)}
          {...props}
        >
          {children}
        </select>
        <Icon
          name="chevronDown"
          className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted"
        />
      </div>
    );
  },
);
