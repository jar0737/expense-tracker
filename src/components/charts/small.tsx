"use client";

import { categoryColor } from "@/lib/palette";
import { motion } from "motion/react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatEUR } from "@/lib/money";
import { ChartFigure, LegendKey } from "./ChartFigure";
import {
  bulletLayout,
  fanGeometry,
  heatLevel,
  ringArcs,
  sparkPaths,
  type FanDatum,
  type RingDatum,
} from "./geometry";

const EASE = [0.2, 0.7, 0.2, 1] as const;

// --- BulletBar --------------------------------------------------------------------------------

/**
 * A budget bar on a scale up to 130 %: mint within the budget, a hatched orange part beyond
 * it, a mark at the budget (the ceiling) and a thin one at the warning threshold.
 */
export function BulletBar({
  spentCents,
  budgetCents,
  thresholdPct = null,
  label,
  animate = true,
  delay = 0,
  thin = false,
  className,
}: {
  spentCents: number;
  budgetCents: number;
  /** Mark of the warning threshold; null leaves it out, as on the overview. */
  thresholdPct?: number | null;
  /** aria-label, such as „Freizeit: 116 Prozent des Budgets“. */
  label: string;
  animate?: boolean;
  /** Seconds, for staggered bars. */
  delay?: number;
  /** 8 px instead of 14 px, as on the phone. */
  thin?: boolean;
  className?: string;
}) {
  const bar = bulletLayout(spentCents, budgetCents, thresholdPct ?? 0);
  // Grows from the left on the first load; later changes of the width glide.
  const grow = (extraDelay = 0, duration = 0.8) => ({
    initial: animate ? { scaleX: 0 } : false,
    animate: { scaleX: 1 },
    transition: { duration, delay: delay + extraDelay, ease: EASE },
  });
  const glide = "transition-[width,left] duration-[450ms] ease-app";
  return (
    <div
      role="img"
      aria-label={label}
      className={cn("relative w-full rounded-control bg-raised", thin ? "h-2" : "h-3.5", className)}
    >
      <motion.span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-0 left-0 rounded-l-control",
          glide,
          bar.beyondPct === 0 && "rounded-r-control",
        )}
        {...grow()}
        style={{
          width: `${bar.withinPct}%`,
          transformOrigin: "0 50%",
          background: bar.beyondPct > 0 ? "var(--over)" : "var(--data)",
        }}
      />
      {bar.beyondPct > 0 && (
        <motion.span
          aria-hidden="true"
          className={cn("absolute inset-y-0 rounded-r-control", glide)}
          {...grow(0.3, 0.5)}
          style={{
            width: `${bar.beyondPct}%`,
            left: `${bar.budgetPct}%`,
            transformOrigin: "0 50%",
            background:
              "repeating-linear-gradient(135deg, var(--over) 0 3px, color-mix(in srgb, var(--over) 35%, transparent) 3px 6px)",
          }}
        />
      )}
      <span
        aria-hidden="true"
        className="absolute -inset-y-1 w-0.5 rounded-full bg-budget transition-[left] duration-[450ms] ease-app"
        style={{ left: `${bar.budgetPct}%` }}
      />
      {thresholdPct !== null && (
        <span
          aria-hidden="true"
          className="absolute -inset-y-0.5 w-px bg-warn transition-[left] duration-[450ms] ease-app"
          style={{ left: `${bar.thresholdPct}%` }}
        />
      )}
    </div>
  );
}

// --- Ring -------------------------------------------------------------------------------------

/** A ring with 2-px gaps between the segments, and a value in the middle. */
export function Ring({
  data,
  label,
  center,
  size = 168,
  animate = true,
  className,
}: {
  data: RingDatum[];
  label: string;
  center?: ReactNode;
  size?: number;
  animate?: boolean;
  className?: string;
}) {
  const outer = size / 2;
  const arcs = ringArcs(data, outer, outer * 0.68, 2);
  const total = data.reduce((sum, datum) => sum + datum.value, 0);
  return (
    <ChartFigure
      className={className}
      table={{
        caption: label,
        columns: ["Kategorie", "Betrag", "Anteil"],
        rows: arcs.map((slice) => [
          slice.label,
          formatEUR(slice.value),
          `${Math.round(slice.share * 100)} %`,
        ]),
      }}
    >
      <div
        className="relative mx-auto"
        style={{ width: size, height: size }}
        role="img"
        aria-label={label}
      >
        <motion.svg
          aria-hidden="true"
          viewBox={`${-outer} ${-outer} ${size} ${size}`}
          className="size-full"
          initial={animate ? { rotate: -120, scale: 0.8, opacity: 0 } : false}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          transition={{ duration: 0.9, delay: 0.3, ease: EASE }}
        >
          {arcs.length === 0 && (
            <circle
              r={outer * 0.84}
              fill="none"
              stroke="var(--raised)"
              strokeWidth={outer * 0.32}
            />
          )}
          {arcs.map((slice) => (
            <path key={slice.label} d={slice.path} style={{ fill: categoryColor(slice.color) }} />
          ))}
        </motion.svg>
        <div className="absolute inset-0 grid place-content-center text-center">
          {center ?? <span className="fig text-sm text-text">{formatEUR(total)}</span>}
        </div>
      </div>
    </ChartFigure>
  );
}

// --- Sparkline --------------------------------------------------------------------------------

/** A small line of the last months, for the key figures. */
export function Sparkline({
  values,
  label,
  color = "var(--data)",
  width = 200,
  height = 36,
  className,
}: {
  values: number[];
  label: string;
  color?: string;
  width?: number;
  height?: number;
  className?: string;
}) {
  const gradient = useId().replace(/:/g, "");
  const { line, area } = sparkPaths(values, { width, height });
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={cn("block h-9 w-full", className)}
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradient})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// --- HeatGrid ---------------------------------------------------------------------------------

export interface HeatRow {
  label: ReactNode;
  values: (number | null)[];
}

/**
 * A grid of cells on a one-hue scale: the calendar of daily spending or the table of budget
 * use per month. Cells over `overAt` turn orange and say so in their label.
 */
export function HeatGrid({
  columns,
  rows,
  label,
  format,
  max,
  overAt,
  columnWidth = "minmax(2.75rem, 4.5rem)",
  className,
}: {
  columns: string[];
  rows: HeatRow[];
  label: string;
  format: (value: number) => string;
  max?: number;
  /** Values above this are drawn orange, such as 100 for percent of budget. */
  overAt?: number;
  columnWidth?: string;
  className?: string;
}) {
  const top = max ?? Math.max(0, ...rows.flatMap((row) => row.values.map((value) => value ?? 0)));
  const plainLabel = (value: ReactNode) => (typeof value === "string" ? value : "");
  return (
    <ChartFigure
      className={className}
      legend={
        <>
          <LegendKey color="color-mix(in srgb, var(--heat) 20%, transparent)" kind="block">
            wenig
          </LegendKey>
          <LegendKey color="var(--heat)" kind="block">
            viel
          </LegendKey>
          {overAt !== undefined && (
            <LegendKey color="var(--over)" kind="block">
              über {format(overAt)}
            </LegendKey>
          )}
        </>
      }
      table={{
        caption: label,
        columns: ["", ...columns],
        rows: rows.map((row) => [
          row.label,
          ...row.values.map((value) => (value === null ? "–" : format(value))),
        ]),
      }}
    >
      <div role="img" aria-label={label} className="overflow-x-auto">
        <div
          className="grid min-w-max gap-1 text-[11px]"
          style={{ gridTemplateColumns: `auto repeat(${columns.length}, ${columnWidth})` }}
        >
          <span aria-hidden="true" />
          {columns.map((column) => (
            <span key={column} aria-hidden="true" className="pb-1 text-center text-muted">
              {column}
            </span>
          ))}
          {rows.map((row, rowIndex) => (
            <div key={rowIndex} className="contents">
              <span
                aria-hidden="true"
                className="flex items-center pr-2 text-[12px] whitespace-nowrap text-text-2"
              >
                {row.label}
              </span>
              {row.values.map((value, index) => {
                const over = overAt !== undefined && value !== null && value > overAt;
                const level = heatLevel(value, top);
                return (
                  <span
                    key={index}
                    aria-hidden="true"
                    title={`${plainLabel(row.label)} ${columns[index]}: ${value === null ? "keine Daten" : format(value)}${over ? ", überschritten" : ""}`}
                    className={cn(
                      "fig flex h-9 items-center justify-center rounded-[8px] text-[11px]",
                      value === null && "border border-dashed border-line",
                      // Dark ink on strong fills, the text colour on light ones, so both themes reach 4.5:1.
                      over || level >= 4
                        ? "text-[light-dark(#ffffff,var(--primary-ink))]"
                        : level === 3
                          ? "text-[light-dark(var(--text),var(--primary-ink))]"
                          : "text-text",
                    )}
                    style={{
                      background: over
                        ? "var(--over)"
                        : level > 0
                          ? `color-mix(in srgb, var(--heat) ${level * 18 + 8}%, transparent)`
                          : undefined,
                    }}
                  >
                    {value === null ? "" : format(value)}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </ChartFigure>
  );
}

// --- FanChart ---------------------------------------------------------------------------------

/** The expected course with its spread as a band, and a target as the ceiling line. */
export function FanChart({
  data,
  label,
  target,
  targetLabel = "Ziel",
  dateIndex = null,
  dateLabel = "Zieldatum",
  reachIndex = null,
  height = 200,
  animate = true,
  className,
}: {
  data: FanDatum[];
  label: string;
  target?: number | null;
  targetLabel?: string;
  /** Column of the target date, drawn as a dashed vertical line. */
  dateIndex?: number | null;
  dateLabel?: string;
  /** Column where the expected course reaches the target, drawn as a point on the target line. */
  reachIndex?: number | null;
  height?: number;
  animate?: boolean;
  className?: string;
}) {
  const W = 600;
  const fan = fanGeometry(data, { width: W, height }, target);
  // Share of the width at a column, as in fanGeometry.
  const xAt = (index: number) => (data.length === 1 ? 0.5 : index / (data.length - 1));
  return (
    <ChartFigure
      className={className}
      legend={
        <>
          <LegendKey color="var(--forecast)">Erwartet</LegendKey>
          <LegendKey color="color-mix(in srgb, var(--forecast) 25%, transparent)" kind="block">
            Spanne
          </LegendKey>
          {target != null && <LegendKey color="var(--budget)">{targetLabel}</LegendKey>}
          {dateIndex !== null && (
            <LegendKey color="var(--text-2)" kind="dashed">
              {dateLabel}
            </LegendKey>
          )}
          {reachIndex !== null && (
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="size-2.5 rounded-full bg-budget" />
              Ziel erreicht
            </span>
          )}
        </>
      }
      table={{
        caption: label,
        columns: ["Monat", "Erwartet", "Niedrig", "Hoch"],
        rows: data.map((datum) => [
          datum.label,
          formatEUR(datum.expected),
          formatEUR(datum.low),
          formatEUR(datum.high),
        ]),
      }}
    >
      <div role="img" aria-label={label} className="relative">
        <motion.svg
          aria-hidden="true"
          viewBox={`0 0 ${W} ${height}`}
          preserveAspectRatio="none"
          className="block w-full"
          style={{ height }}
          initial={animate ? { clipPath: "inset(0 100% 0 0)" } : false}
          animate={{ clipPath: "inset(0 0% 0 0)" }}
          transition={{ duration: 1.3, delay: 0.2, ease: [0.45, 0, 0.2, 1] }}
        >
          <line
            x1="0"
            x2={W}
            y1={height}
            y2={height}
            stroke="var(--line-strong)"
            vectorEffect="non-scaling-stroke"
          />
          {fan.targetY !== null && (
            <rect x="0" y="0" width={W} height={Math.max(0, fan.targetY)} fill="var(--ceiling)" />
          )}
          <path d={fan.band} fill="color-mix(in srgb, var(--forecast) 22%, transparent)" />
          <path
            d={fan.line}
            fill="none"
            stroke="var(--forecast)"
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />
          {fan.targetY !== null && (
            <line
              x1="0"
              x2={W}
              y1={fan.targetY}
              y2={fan.targetY}
              stroke="var(--budget)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {dateIndex !== null && (
            <line
              x1={xAt(dateIndex) * W}
              x2={xAt(dateIndex) * W}
              y1="0"
              y2={height}
              stroke="var(--text-2)"
              strokeWidth="1.5"
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </motion.svg>
        {/* HTML, so the point stays round in the stretched drawing. */}
        {reachIndex !== null && fan.targetY !== null && (
          <span
            aria-hidden="true"
            className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-panel bg-budget"
            style={{ left: `${xAt(reachIndex) * 100}%`, top: fan.targetY }}
          />
        )}
        <div aria-hidden="true" className="mt-1 flex justify-between text-[11px] text-muted">
          {data.map((datum, index) =>
            index % Math.ceil(data.length / 6) === 0 || index === data.length - 1 ? (
              <span key={datum.label}>{datum.label}</span>
            ) : null,
          )}
        </div>
      </div>
    </ChartFigure>
  );
}
