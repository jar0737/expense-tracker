import { categoryColor } from "@/lib/palette";
import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatEUR, formatShortEUR } from "@/lib/money";
import { Icon, type IconName } from "./icons";

/**
 * A rounded panel whose cells are divided by 1 px lines, as in the mockup: the gap between
 * the cells shows the line colour of the board behind them.
 */
export function Board({
  columns,
  className,
  children,
  ...props
}: {
  columns?: string;
  className?: string;
  children: ReactNode;
} & ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn(
        "grid gap-px overflow-hidden rounded-panel border border-line bg-line",
        className,
      )}
      style={columns ? { gridTemplateColumns: columns } : undefined}
      {...props}
    >
      {children}
    </div>
  );
}

export function Cell<T extends ElementType = "section">({
  as,
  className,
  children,
  ...props
}: { as?: T; className?: string; children: ReactNode } & Omit<ComponentPropsWithoutRef<T>, "as">) {
  const Element = (as ?? "section") as ElementType;
  return (
    <Element className={cn("min-w-0 bg-panel p-5 sm:p-6", className)} {...props}>
      {children}
    </Element>
  );
}

export type BudgetStatus = "OK" | "WARN" | "FULL" | "OVER";

const STATUS: Record<BudgetStatus, { label: string; icon: IconName; color: string }> = {
  OK: { label: "Im Rahmen", icon: "check", color: "text-ok" },
  WARN: { label: "Warnschwelle", icon: "warn", color: "text-warn" },
  FULL: { label: "Ausgeschöpft", icon: "full", color: "text-text-2" },
  OVER: { label: "Überschritten", icon: "over", color: "text-over" },
};

/** A status as symbol and word, never as colour alone. */
export function StatusLabel({
  status,
  label,
  className,
}: {
  status: BudgetStatus;
  /** Replaces the standard word, such as „13 € über Budget“. */
  label?: ReactNode;
  className?: string;
}) {
  const { label: word, icon, color } = STATUS[status];
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 text-[13px] font-semibold", color, className)}
    >
      <Icon name={icon} size={15} strokeWidth={2.2} />
      {label ?? word}
    </span>
  );
}

/** An amount in cents, formatted in German: „1.234,56 €“. */
export function Money({
  cents,
  short = false,
  signed = false,
  className,
}: {
  cents: number;
  /** Leaves out ",00" of whole amounts. */
  short?: boolean;
  /** Shows a plus sign for positive amounts, as for income. */
  signed?: boolean;
  className?: string;
}) {
  const text = (short ? formatShortEUR : formatEUR)(cents);
  return (
    <span className={cn("fig whitespace-nowrap", className)}>
      {signed && cents > 0 ? "+" : ""}
      {text}
    </span>
  );
}

/** The colour of a category; from the eighth category on with a stripe pattern as well. */
export function CategorySwatch({
  color,
  patterned = false,
  size = 12,
  className,
}: {
  color: string;
  patterned?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block shrink-0 rounded-[4px]", className)}
      style={{
        width: size,
        height: size,
        backgroundColor: categoryColor(color),
        backgroundImage: patterned
          ? "repeating-linear-gradient(135deg, transparent 0 2px, rgba(0,0,0,.45) 2px 4px)"
          : undefined,
      }}
    />
  );
}
