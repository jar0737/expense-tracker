/**
 * Pure geometry of the charts: paths and positions from data, without React or the DOM, so it
 * can be tested on its own. All amounts are cents.
 */
import { scaleLinear } from "d3-scale";
import { arc, area, line, pie } from "d3-shape";

export interface Size {
  width: number;
  height: number;
}

const round = (value: number) => Math.round(value * 10) / 10;

/** A "nice" upper end for an axis that holds every value with some room above. */
export function niceMax(...values: number[]): number {
  const max = Math.max(1, ...values) * 1.08;
  return scaleLinear().domain([0, max]).nice(4).domain()[1]!;
}

// --- Burn chart -------------------------------------------------------------------------------

export interface BurnInput {
  daysInMonth: number;
  /** Spending up to and including day 1, 2, … today. */
  cumulative: number[];
  budgetCents: number;
  /** Fixed costs of day 1: where the planned pace starts. */
  planStartCents: number;
  projectedEndCents: number;
}

export interface BurnGeometry {
  max: number;
  x: (day: number) => number;
  y: (cents: number) => number;
  today: number;
  line: string;
  area: string;
  projection: string | null;
  plan: string;
  budgetY: number;
  todayPoint: { x: number; y: number } | null;
  endPoint: { x: number; y: number } | null;
  /** Spending on a day: actual up to today, then along the projection. */
  valueOn: (day: number) => { cents: number; actual: boolean };
  planOn: (day: number) => number;
}

export function burnGeometry(input: BurnInput, { width, height }: Size): BurnGeometry {
  const { daysInMonth, cumulative, budgetCents, planStartCents, projectedEndCents } = input;
  const today = cumulative.length;
  const max = niceMax(budgetCents, projectedEndCents, ...cumulative);
  const xScale = scaleLinear().domain([1, daysInMonth]).range([0, width]);
  const yScale = scaleLinear().domain([0, max]).range([height, 0]);
  const x = (day: number) => round(xScale(day));
  const y = (cents: number) => round(yScale(cents));

  const points = cumulative.map((cents, index) => [index + 1, cents] as const);
  const linePath = line<readonly [number, number]>()
    .x(([day]) => x(day))
    .y(([, cents]) => y(cents))(points);
  const areaPath = area<readonly [number, number]>()
    .x(([day]) => x(day))
    .y0(height)
    .y1(([, cents]) => y(cents))(points);

  const last = cumulative.at(-1) ?? 0;
  const perDay =
    today > 0 && today < daysInMonth ? (projectedEndCents - last) / (daysInMonth - today) : 0;
  const planOn = (day: number) =>
    planStartCents + ((budgetCents - planStartCents) * (day - 1)) / Math.max(1, daysInMonth - 1);
  const valueOn = (day: number) =>
    day <= today
      ? { cents: cumulative[day - 1] ?? 0, actual: true }
      : { cents: Math.round(last + (day - today) * perDay), actual: false };

  return {
    max,
    x,
    y,
    today,
    line: today > 0 ? (linePath ?? "") : "",
    area: today > 0 ? (areaPath ?? "") : "",
    projection:
      today > 0 && today < daysInMonth
        ? `M${x(today)} ${y(last)} L${x(daysInMonth)} ${y(projectedEndCents)}`
        : null,
    plan: `M${x(1)} ${y(planOn(1))} L${x(daysInMonth)} ${y(planOn(daysInMonth))}`,
    budgetY: y(budgetCents),
    todayPoint: today > 0 ? { x: x(today), y: y(last) } : null,
    endPoint:
      today > 0 && today < daysInMonth ? { x: x(daysInMonth), y: y(projectedEndCents) } : null,
    valueOn,
    planOn,
  };
}

// --- Columns ----------------------------------------------------------------------------------

export interface ColumnDatum {
  label: string;
  value: number;
  /** A range such as the forecast spread, drawn as a whisker. */
  range?: [number, number];
}

export interface ColumnBox {
  x: number;
  width: number;
  y: number;
  height: number;
  over: boolean;
  whisker: { y1: number; y2: number } | null;
}

export function columnLayout(
  data: ColumnDatum[],
  { width, height }: Size,
  options: { budget?: number | null; gap?: number } = {},
): { max: number; y: (cents: number) => number; columns: ColumnBox[]; budgetY: number | null } {
  const budget = options.budget ?? null;
  const max = niceMax(
    budget ?? 0,
    ...data.flatMap((datum) => [datum.value, ...(datum.range ?? [])]),
  );
  const y = (cents: number) => round(height - (cents / max) * height);
  const slot = width / Math.max(1, data.length);
  const gap = Math.min(options.gap ?? 0.28, 0.9);
  const columnWidth = round(slot * (1 - gap));
  return {
    max,
    y,
    budgetY: budget === null ? null : y(budget),
    columns: data.map((datum, index) => ({
      x: round(index * slot + (slot - columnWidth) / 2),
      width: columnWidth,
      y: y(datum.value),
      height: round(height - y(datum.value)),
      over: budget !== null && datum.value > budget,
      whisker: datum.range ? { y1: y(datum.range[1]), y2: y(datum.range[0]) } : null,
    })),
  };
}

// --- Bullet bar -------------------------------------------------------------------------------

/**
 * A budget bar on a scale of 130 % of the budget, as in the mockup: the part within budget,
 * the part beyond it, and the positions of budget and threshold, all as percent of the width.
 */
export function bulletLayout(
  spentCents: number,
  budgetCents: number,
  thresholdPct: number,
  scalePct = 130,
) {
  const pct = budgetCents > 0 ? (spentCents / budgetCents) * 100 : spentCents > 0 ? scalePct : 0;
  const within = (Math.min(pct, 100) / scalePct) * 100;
  const beyond = pct > 100 ? ((Math.min(pct, scalePct) - 100) / scalePct) * 100 : 0;
  return {
    pct: Math.round(pct),
    withinPct: round(within),
    beyondPct: round(beyond),
    budgetPct: round((100 / scalePct) * 100),
    thresholdPct: round((thresholdPct / scalePct) * 100),
    clipped: pct > scalePct,
  };
}

// --- Ring -------------------------------------------------------------------------------------

export interface RingDatum {
  label: string;
  value: number;
  color: string;
}

/** Segments of a ring with a gap of `gapPx` pixels between them at the outer radius. */
export function ringArcs(data: RingDatum[], outer: number, inner: number, gapPx = 2) {
  const visible = data.filter((datum) => datum.value > 0);
  const total = visible.reduce((sum, datum) => sum + datum.value, 0);
  const slices = pie<RingDatum>()
    .value((datum) => datum.value)
    .sort(null)
    .padAngle(visible.length > 1 ? gapPx / outer : 0)(visible);
  const draw = arc<(typeof slices)[number]>().outerRadius(outer).innerRadius(inner);
  return slices.map((slice) => ({
    ...slice.data,
    path: draw(slice) ?? "",
    share: total > 0 ? slice.data.value / total : 0,
  }));
}

// --- Sparkline --------------------------------------------------------------------------------

export function sparkPaths(values: number[], { width, height }: Size, pad = 3) {
  if (values.length === 0) return { line: "", area: "" };
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const points = values.map((value, index) => [
    round(values.length === 1 ? width / 2 : (index / (values.length - 1)) * width),
    round(height - pad - ((value - min) / span) * (height - pad * 2)),
  ]);
  const linePath = `M${points.map(([px, py]) => `${px} ${py}`).join(" L")}`;
  return {
    line: linePath,
    area: `${linePath} L${points.at(-1)![0]} ${height} L${points[0]![0]} ${height} Z`,
  };
}

// --- Fan --------------------------------------------------------------------------------------

export interface FanDatum {
  label: string;
  expected: number;
  low: number;
  high: number;
}

export function fanGeometry(data: FanDatum[], { width, height }: Size, target?: number | null) {
  const max = niceMax(target ?? 0, ...data.map((datum) => datum.high));
  const x = (index: number) =>
    round(data.length === 1 ? width / 2 : (index / (data.length - 1)) * width);
  const y = (cents: number) => round(height - (cents / max) * height);
  const band = area<FanDatum>()
    .x((_, index) => x(index))
    .y0((datum) => y(datum.low))
    .y1((datum) => y(datum.high))(data);
  const expected = line<FanDatum>()
    .x((_, index) => x(index))
    .y((datum) => y(datum.expected))(data);
  return {
    max,
    x,
    y,
    band: data.length > 0 ? (band ?? "") : "",
    line: data.length > 0 ? (expected ?? "") : "",
    targetY: target == null ? null : y(target),
    /** The first index whose expected value reaches the target. */
    reachIndex: target == null ? -1 : data.findIndex((datum) => datum.expected >= target),
  };
}

// --- Heat grid --------------------------------------------------------------------------------

/** Opacity steps of the one-hue scale: 0 for nothing, then five visible steps. */
export function heatLevel(value: number | null, max: number): number {
  if (value === null || value <= 0 || max <= 0) return 0;
  return Math.min(5, Math.max(1, Math.ceil((value / max) * 5)));
}
