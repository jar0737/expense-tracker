import { cn } from "@/lib/cn";

/** The wordmark with three columns: the month as columns, the middle one the highest. */
export function Wordmark({
  stacked = false,
  className,
}: {
  stacked?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <span
        aria-hidden="true"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-primary text-primary-ink"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        >
          <path d="M5 19V11M12 19V5M19 19v-5" />
        </svg>
      </span>
      <span className="text-[17px] leading-[1.05] font-black tracking-[-0.02em] text-text">
        Expenses{stacked ? <br /> : " "}Tracker
      </span>
    </span>
  );
}
