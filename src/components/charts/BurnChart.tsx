"use client";

import { motion } from "motion/react";
import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@/lib/cn";
import { germanMonth } from "@/lib/dates";
import { formatEUR, formatShortEUR } from "@/lib/money";
import { ChartFigure, LegendKey } from "./ChartFigure";
import { burnGeometry, type BurnInput } from "./geometry";

const W = 1000;
const H = 260;
const EASE = [0.2, 0.7, 0.2, 1] as const;
const EASE_REVEAL = [0.45, 0, 0.2, 1] as const;

export interface BurnChartProps extends BurnInput {
  /** "2026-10": names the days in tooltips and labels. */
  month: string;
  /** Plays the loading sequence from DESIGN.md. */
  animate?: boolean;
  /** The running month: marks today and labels it. */
  isCurrent?: boolean;
  /** Without the legend below, when the page shows it elsewhere. */
  showLegend?: boolean;
  /** Small variant for phones: lower, without amount axis. */
  compact?: boolean;
  className?: string;
}

/** "Okt." for Oktober, "Mai" for Mai. */
function shortMonth(name: string): string {
  return name.length > 4 ? `${name.slice(0, 3)}.` : name;
}

/**
 * Spending of the month so far, the planned pace and the projection to the month's end. The
 * budget is the ceiling: a line with a faint band above it, and whatever rises through it is
 * drawn orange.
 */
export function BurnChart({
  month,
  animate = true,
  isCurrent = false,
  showLegend = true,
  compact = false,
  className,
  ...input
}: BurnChartProps) {
  const geometry = burnGeometry(input, { width: W, height: H });
  const [hover, setHover] = useState<number | null>(null);
  const [fromKeyboard, setFromKeyboard] = useState(false);
  const clip = useId().replace(/:/g, "");
  const gradient = `${clip}-gradient`;
  const monthName = germanMonth(month).split(" ")[0];
  const { daysInMonth, budgetCents, projectedEndCents, cumulative } = input;
  const today = geometry.today;
  const spent = cumulative.at(-1) ?? 0;
  const over = projectedEndCents - budgetCents;

  const label = [
    `Ausgaben im ${monthName}: ${formatEUR(spent)} bis zum ${today}.`,
    `Budget ${formatEUR(budgetCents)}.`,
    geometry.projection
      ? `Prognose zum Monatsende ${formatEUR(projectedEndCents)}, ${formatEUR(Math.abs(over))} ${over > 0 ? "über" : "unter"} dem Budget.`
      : "",
  ].join(" ");

  const dayFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    return Math.round(share * (daysInMonth - 1)) + 1;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = hover ?? (today || 1);
    const next =
      event.key === "ArrowRight"
        ? current + 1
        : event.key === "ArrowLeft"
          ? current - 1
          : event.key === "Home"
            ? 1
            : event.key === "End"
              ? daysInMonth
              : null;
    if (next === null) return;
    event.preventDefault();
    setFromKeyboard(true);
    setHover(Math.min(daysInMonth, Math.max(1, next)));
  };

  // As in the mockup: "1. Okt.", "8.", "12. heute", "22.", "31. Okt."
  const markToday = isCurrent && today > 0 && today < daysInMonth;
  const days = compact
    ? [1, ...(markToday ? [today] : []), daysInMonth]
    : [1, 8, markToday ? today : 15, 22, daysInMonth];
  const dayLabels = [...new Set(days)].map((day) => ({
    day,
    strong: markToday && day === today,
    text:
      markToday && day === today
        ? `${day}. heute`
        : !compact && (day === 1 || day === daysInMonth)
          ? `${day}. ${shortMonth(monthName ?? "")}`
          : `${day}.`,
  }));

  const point = hover === null ? null : geometry.valueOn(hover);
  const tipLeft = hover === null ? 0 : (geometry.x(hover) / W) * 100;
  const endOver = projectedEndCents > budgetCents;

  const reveal = animate
    ? {
        initial: { clipPath: "inset(0 100% 0 0)" },
        animate: { clipPath: "inset(0 0% 0 0)" },
        transition: { duration: 1.3, delay: 0.2, ease: EASE_REVEAL },
      }
    : {};
  const pop = (delay: number) =>
    animate
      ? {
          initial: { scale: 0.4, opacity: 0 },
          animate: { scale: [0.4, 1.2, 1], opacity: 1 },
          transition: { duration: 0.45, delay, ease: EASE },
        }
      : {};

  return (
    <ChartFigure
      className={className}
      legend={
        showLegend && (
          <>
            <LegendKey color="var(--data)">Ausgegeben</LegendKey>
            <LegendKey color="var(--forecast)" kind="dashed">
              Prognose
            </LegendKey>
            <LegendKey color="var(--muted)" kind="dashed">
              Plan-Tempo
            </LegendKey>
            <LegendKey color="var(--budget)">Budget</LegendKey>
            <LegendKey color="var(--over)" kind="block">
              Über dem Budget
            </LegendKey>
          </>
        )
      }
      table={{
        caption: `Ausgaben im ${monthName} je Tag, aufsummiert`,
        columns: ["Tag", "Ausgegeben", "Plan-Tempo"],
        rows: [
          ...cumulative.map((cents, index) => [
            `${index + 1}. ${monthName}`,
            formatEUR(cents),
            formatEUR(Math.round(geometry.planOn(index + 1))),
          ]),
          ...(geometry.projection
            ? [
                [
                  `${daysInMonth}. ${monthName} (Prognose)`,
                  formatEUR(projectedEndCents),
                  formatEUR(budgetCents),
                ],
              ]
            : []),
        ],
      }}
    >
      <div className={cn("relative pb-7", !compact && "pl-12")}>
        <div
          className={cn("relative", compact ? "h-[110px]" : "h-[220px] sm:h-[260px]")}
          role="img"
          aria-label={label}
        >
          {/* Axis: three amounts on the left. */}
          {(compact ? [] : [geometry.max, geometry.max / 2, 0]).map((value) => (
            <span
              key={value}
              aria-hidden="true"
              className="fig absolute -left-12 w-10 -translate-y-1/2 text-right text-[11px] text-muted"
              style={{ top: `${(geometry.y(value) / H) * 100}%` }}
            >
              {formatShortEUR(Math.round(value / 100) * 100)}
            </span>
          ))}
          <motion.svg
            aria-hidden="true"
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            {...reveal}
          >
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--data)" stopOpacity="0.32" />
                <stop offset="1" stopColor="var(--data)" stopOpacity="0" />
              </linearGradient>
              <clipPath id={`${clip}-above`}>
                <rect x="0" y="-20" width={W} height={geometry.budgetY + 20} />
              </clipPath>
            </defs>
            {[0.5, 1].map((share) => (
              <line
                key={share}
                x1="0"
                x2={W}
                y1={geometry.y(geometry.max * share)}
                y2={geometry.y(geometry.max * share)}
                stroke="var(--line)"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <line
              x1="0"
              x2={W}
              y1={H}
              y2={H}
              stroke="var(--line-strong)"
              vectorEffect="non-scaling-stroke"
            />
            {/* The ceiling: a faint band above the budget line. */}
            <rect
              x="0"
              y="0"
              width={W}
              height={Math.max(0, geometry.budgetY)}
              fill="var(--ceiling)"
            />
            <path
              d={geometry.plan}
              fill="none"
              stroke="var(--muted)"
              strokeWidth="1.5"
              strokeDasharray="3 5"
              vectorEffect="non-scaling-stroke"
            />
            <path d={geometry.area} fill={`url(#${gradient})`} />
            <path
              d={geometry.line}
              fill="none"
              stroke="var(--data)"
              strokeWidth="3"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {geometry.projection && (
              <path
                d={geometry.projection}
                fill="none"
                stroke="var(--forecast)"
                strokeWidth="2"
                strokeDasharray="7 6"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {/* Whatever breaks through the ceiling, again in orange. */}
            <g clipPath={`url(#${clip}-above)`}>
              <path d={geometry.area} fill="var(--over-wash)" />
              <path
                d={geometry.line}
                fill="none"
                stroke="var(--over)"
                strokeWidth="3"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {geometry.projection && (
                <path
                  d={geometry.projection}
                  fill="none"
                  stroke="var(--over)"
                  strokeWidth="2"
                  strokeDasharray="7 6"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </g>
            <line
              x1="0"
              x2={W}
              y1={geometry.budgetY}
              y2={geometry.budgetY}
              stroke="var(--budget)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            {markToday && !compact && (
              <line
                x1={geometry.x(today)}
                x2={geometry.x(today)}
                y1="0"
                y2={H}
                stroke="var(--text-2)"
                strokeOpacity="0.6"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {hover !== null && (
              <line
                x1={geometry.x(hover)}
                x2={geometry.x(hover)}
                y1="0"
                y2={H}
                stroke="var(--text-2)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </motion.svg>

          <span
            aria-hidden="true"
            className="fig absolute right-0 -translate-y-[calc(100%+4px)] rounded-control bg-bg/80 px-2 text-[11px] text-text-2"
            style={{ top: `${(geometry.budgetY / H) * 100}%` }}
          >
            Budget {formatShortEUR(budgetCents)}
          </span>

          {geometry.todayPoint && (
            <motion.span
              aria-hidden="true"
              className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-bg"
              style={{
                left: `${(geometry.todayPoint.x / W) * 100}%`,
                top: `${(geometry.todayPoint.y / H) * 100}%`,
                background: spent > budgetCents ? "var(--over)" : "var(--data)",
              }}
              {...pop(0.75)}
            />
          )}
          {geometry.endPoint && (
            <motion.span
              aria-hidden="true"
              className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left: `${(geometry.endPoint.x / W) * 100}%`,
                top: `${(geometry.endPoint.y / H) * 100}%`,
                background: endOver ? "var(--over)" : "var(--forecast)",
              }}
              {...pop(1.4)}
            />
          )}

          {/* Crosshair: pointer and arrow keys. */}
          <div
            tabIndex={0}
            role="group"
            aria-label={`Tageswerte im ${monthName}. Mit den Pfeiltasten von Tag zu Tag.`}
            className="absolute inset-0 cursor-crosshair rounded-cell focus-visible:outline-offset-4"
            onPointerMove={(event) => {
              setFromKeyboard(false);
              setHover(dayFromPointer(event));
            }}
            onPointerLeave={() => !fromKeyboard && setHover(null)}
            onKeyDown={onKeyDown}
            onBlur={() => setHover(null)}
          />
          {point && hover !== null && (
            <div
              className="pointer-events-none absolute top-2 z-10 grid min-w-44 gap-0.5 rounded-cell border border-line-strong bg-glass px-3 py-2 text-[13px] shadow-[var(--shadow-float)] backdrop-blur-[16px]"
              style={{
                left: `${tipLeft}%`,
                transform: tipLeft > 65 ? "translateX(calc(-100% - 10px))" : "translateX(10px)",
              }}
            >
              <span className="text-text-2">
                {hover}. {monthName}
              </span>
              <span className="fig text-base font-medium text-text">{formatEUR(point.cents)}</span>
              <span className="text-muted">
                {point.actual
                  ? `Plan-Tempo ${formatEUR(Math.round(geometry.planOn(hover)))}`
                  : "Prognose bei üblichem Tempo"}
              </span>
            </div>
          )}
          <p aria-live="polite" className="sr-only">
            {fromKeyboard && point && hover !== null
              ? `${hover}. ${monthName}: ${formatEUR(point.cents)}${point.actual ? "" : ", Prognose"}`
              : ""}
          </p>
        </div>
        <div
          aria-hidden="true"
          className={cn(
            "fig absolute right-0 bottom-0 flex justify-between text-[11px] text-muted",
            !compact && "left-12",
            compact && "left-0",
          )}
        >
          {dayLabels.map(({ day, text, strong }) => (
            <span key={day} className={cn(strong && "font-semibold text-text")}>
              {text}
            </span>
          ))}
        </div>
      </div>
    </ChartFigure>
  );
}
