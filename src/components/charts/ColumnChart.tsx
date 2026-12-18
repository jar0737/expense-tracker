"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatEUR, formatShortEUR } from "@/lib/money";
import { ChartFigure, LegendKey, type ChartTable } from "./ChartFigure";
import { columnLayout, type ColumnDatum } from "./geometry";

const W = 600;
const EASE = [0.2, 0.7, 0.2, 1] as const;

export interface Column extends ColumnDatum {
  /** Longer name for tooltip and table, such as „September 2026“. */
  title?: string;
  /** Drawn as forecast: lighter, with a dashed outline. */
  forecast?: boolean;
  /** No data: a short dashed stub instead of a column. */
  empty?: boolean;
}

/**
 * Columns with an optional budget line (the ceiling), spread as whiskers and a tooltip per
 * column for pointer and keyboard. Columns over the budget turn orange.
 */
export function ColumnChart({
  data,
  label,
  budget,
  height = 220,
  animate = true,
  legend,
  table,
  className,
}: {
  data: Column[];
  /** aria-label with the key values. */
  label: string;
  budget?: number | null;
  height?: number;
  animate?: boolean;
  legend?: React.ReactNode;
  table?: ChartTable;
  className?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const layout = columnLayout(data, { width: W, height }, { budget });
  const activeColumn = active === null ? null : data[active];
  const activeBox = active === null ? null : layout.columns[active];
  const stagger = Math.max(0.025, Math.min(0.06, 0.6 / Math.max(1, data.length)));

  return (
    <ChartFigure
      className={className}
      legend={
        legend ?? (
          <>
            <LegendKey color="var(--data)" kind="block">
              Ausgaben
            </LegendKey>
            {budget != null && <LegendKey color="var(--budget)">Budget</LegendKey>}
            {budget != null && (
              <LegendKey color="var(--over)" kind="block">
                Über dem Budget
              </LegendKey>
            )}
          </>
        )
      }
      table={
        table ?? {
          caption: label,
          columns: ["Zeitraum", "Betrag", ...(data.some((datum) => datum.range) ? ["Spanne"] : [])],
          rows: data.map((datum) => [
            datum.title ?? datum.label,
            datum.empty ? "keine Daten" : formatEUR(datum.value),
            ...(datum.range
              ? [`${formatEUR(datum.range[0])} bis ${formatEUR(datum.range[1])}`]
              : []),
          ]),
        }
      }
    >
      <div className="relative" role="img" aria-label={label}>
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${W} ${height}`}
          preserveAspectRatio="none"
          className="block w-full"
          style={{ height }}
        >
          <line
            x1="0"
            x2={W}
            y1={height}
            y2={height}
            stroke="var(--line-strong)"
            vectorEffect="non-scaling-stroke"
          />
          {layout.budgetY !== null && (
            <rect
              x="0"
              y="0"
              width={W}
              height={Math.max(0, layout.budgetY)}
              fill="var(--ceiling)"
            />
          )}
          {layout.columns.map((box, index) => {
            const datum = data[index]!;
            if (datum.empty) {
              return (
                <line
                  key={datum.title ?? index}
                  x1={box.x}
                  x2={box.x + box.width}
                  y1={height - 2}
                  y2={height - 2}
                  stroke="var(--muted)"
                  strokeDasharray="4 4"
                  vectorEffect="non-scaling-stroke"
                />
              );
            }
            const fill = box.over
              ? "var(--over)"
              : datum.forecast
                ? "var(--forecast)"
                : "var(--data)";
            return (
              <g key={datum.title ?? index}>
                <motion.rect
                  rx={Math.min(6, box.width / 4)}
                  fill={fill}
                  fillOpacity={
                    datum.forecast ? 0.35 : active === null || active === index ? 1 : 0.55
                  }
                  stroke={datum.forecast ? fill : "none"}
                  strokeDasharray={datum.forecast ? "4 3" : undefined}
                  vectorEffect="non-scaling-stroke"
                  style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}
                  // Columns that stay glide to their new place and height; new ones grow.
                  initial={
                    animate
                      ? { x: box.x, width: box.width, y: box.y, height: box.height, scaleY: 0 }
                      : false
                  }
                  animate={{ x: box.x, width: box.width, y: box.y, height: box.height, scaleY: 1 }}
                  transition={{
                    scaleY: { duration: 0.7, delay: index * stagger, ease: EASE },
                    x: { duration: 0.45, ease: EASE },
                    width: { duration: 0.45, ease: EASE },
                    y: { duration: 0.45, ease: EASE },
                    height: { duration: 0.45, ease: EASE },
                  }}
                />
                {box.whisker && (
                  <g stroke="var(--text-2)" strokeWidth="1.5" vectorEffect="non-scaling-stroke">
                    <line
                      x1={box.x + box.width / 2}
                      x2={box.x + box.width / 2}
                      y1={box.whisker.y1}
                      y2={box.whisker.y2}
                      vectorEffect="non-scaling-stroke"
                    />
                    <line
                      x1={box.x + box.width * 0.3}
                      x2={box.x + box.width * 0.7}
                      y1={box.whisker.y1}
                      y2={box.whisker.y1}
                      vectorEffect="non-scaling-stroke"
                    />
                    <line
                      x1={box.x + box.width * 0.3}
                      x2={box.x + box.width * 0.7}
                      y1={box.whisker.y2}
                      y2={box.whisker.y2}
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                )}
              </g>
            );
          })}
          {layout.budgetY !== null && (
            <line
              x1="0"
              x2={W}
              y1={layout.budgetY}
              y2={layout.budgetY}
              stroke="var(--budget)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* One focus target per column, for pointer and keyboard. */}
        <div className="absolute inset-0 flex">
          {data.map((datum, index) => (
            <div
              key={index}
              tabIndex={0}
              role="img"
              aria-label={`${datum.title ?? datum.label}: ${datum.empty ? "keine Daten" : formatEUR(datum.value)}`}
              className="h-full flex-1 rounded-[6px] focus-visible:outline-offset-0"
              onPointerEnter={() => setActive(index)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
            />
          ))}
        </div>

        {activeColumn && activeBox && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-10 grid -translate-x-1/2 -translate-y-[calc(100%+8px)] gap-0.5 rounded-cell border border-line-strong bg-glass px-3 py-2 text-[13px] whitespace-nowrap shadow-[var(--shadow-float)] backdrop-blur-[16px]"
            style={{
              left: `${((activeBox.x + activeBox.width / 2) / W) * 100}%`,
              top: `${(Math.min(activeBox.y, activeBox.whisker?.y1 ?? activeBox.y) / height) * 100}%`,
            }}
          >
            <span className="text-text-2">{activeColumn.title ?? activeColumn.label}</span>
            <span
              className={cn(
                "fig text-[15px] font-medium",
                activeBox.over ? "text-over" : "text-text",
              )}
            >
              {activeColumn.empty ? "keine Daten" : formatEUR(activeColumn.value)}
            </span>
            {activeColumn.range && (
              <span className="fig text-muted">
                {formatShortEUR(Math.round(activeColumn.range[0] / 100) * 100)} bis{" "}
                {formatShortEUR(Math.round(activeColumn.range[1] / 100) * 100)}
              </span>
            )}
          </div>
        )}
      </div>
      <div aria-hidden="true" className="-mt-1 flex text-[11px] text-muted">
        {data.map((datum, index) => (
          <span key={index} className="flex-1 truncate text-center">
            {datum.label}
          </span>
        ))}
      </div>
    </ChartFigure>
  );
}
