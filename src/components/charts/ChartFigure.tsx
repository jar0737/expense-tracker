import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/icons";

export interface ChartTable {
  caption: string;
  columns: string[];
  rows: ReactNode[][];
}

/** A legend entry: a line, a dashed line or a block in the colour of a series. */
export function LegendKey({
  color,
  kind = "line",
  children,
}: {
  color: string;
  kind?: "line" | "dashed" | "block";
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden="true"
        className={cn(
          "inline-block w-4 shrink-0",
          kind === "block" ? "h-2.5 rounded-[3px]" : "h-0",
        )}
        style={
          kind === "block"
            ? { background: color }
            : { borderTop: `2px ${kind === "dashed" ? "dashed" : "solid"} ${color}` }
        }
      />
      {children}
    </span>
  );
}

/**
 * Frame of every chart: the drawing, a legend and the same data as a table that can be opened.
 * The drawing itself carries an aria-label with the key values.
 */
export function ChartFigure({
  legend,
  table,
  className,
  children,
}: {
  legend?: ReactNode;
  table: ChartTable;
  className?: string;
  children: ReactNode;
}) {
  return (
    <figure className={cn("m-0 grid min-w-0 gap-3", className)}>
      {children}
      {legend && (
        <figcaption className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-muted">
          {legend}
        </figcaption>
      )}
      <details className="group text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control px-2 -ml-2 text-text-2 hover:text-text [&::-webkit-details-marker]:hidden">
          <Icon name="table" size={16} />
          <span className="group-open:hidden">Als Tabelle anzeigen</span>
          <span className="hidden group-open:inline">Tabelle ausblenden</span>
        </summary>
        <div className="mt-2 overflow-x-auto rounded-cell border border-line">
          <table className="w-full border-collapse text-left text-[13px]">
            <caption className="sr-only">{table.caption}</caption>
            <thead>
              <tr className="bg-raised text-text-2">
                {table.columns.map((column, index) => (
                  <th
                    key={column}
                    scope="col"
                    className={cn("px-3 py-2 font-semibold", index > 0 && "text-right")}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-t border-line">
                  {row.map((cell, index) =>
                    index === 0 ? (
                      <th key={index} scope="row" className="px-3 py-2 font-medium text-text">
                        {cell}
                      </th>
                    ) : (
                      <td key={index} className="fig px-3 py-2 text-right text-text">
                        {cell}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
