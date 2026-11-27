import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./icons";

type Variant = "primary" | "secondary" | "danger" | "quiet";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-primary-ink hover:bg-primary-hover",
  secondary: "border border-line-strong text-text hover:bg-raised hover:border-text-2",
  danger: "bg-danger text-white hover:brightness-110",
  quiet: "text-text-2 hover:bg-raised hover:text-text",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "md" | "lg";
  icon?: IconName;
  /** Shows a spinner, blocks further clicks and keeps the focus on the button. */
  loading?: boolean;
  /** Text while loading, such as „Wird angemeldet …“. */
  loadingLabel?: string;
  children: ReactNode;
}

export const buttonClasses = (variant: Variant = "primary", size: "md" | "lg" = "md") =>
  cn(
    "inline-flex items-center justify-center gap-2 rounded-control px-5 font-bold whitespace-nowrap",
    "transition-[background-color,border-color,color,transform] duration-150 ease-app active:translate-y-px",
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0",
    size === "lg" ? "min-h-[52px] text-[15px]" : "min-h-11 text-sm",
    VARIANTS[variant],
  );

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "primary",
    size = "md",
    icon,
    loading = false,
    loadingLabel,
    className,
    children,
    disabled,
    type,
    onClick,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      className={cn(buttonClasses(variant, size), loading && "cursor-progress", className)}
      disabled={disabled}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      onClick={(event) => {
        // Not `disabled` while loading: that would drop the focus to the page.
        if (loading) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
        />
      ) : (
        icon && <Icon name={icon} size={18} strokeWidth={2.2} />
      )}
      {loading && loadingLabel ? loadingLabel : children}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  /** Required: an icon alone says nothing to a screen reader. */
  "aria-label": string;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, className, type, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-control text-text-2",
        "transition-colors duration-150 hover:bg-raised hover:text-text active:bg-line-strong",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <Icon name={icon} size={20} />
    </button>
  );
});
