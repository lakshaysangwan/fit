import { formatMonthLetter, formatShortDay, formatShortMonth, formatShortMonthWithYear, formatWeekday } from "./dates";
import type { Quantity, Units } from "./figures";
import type { Buckets } from "./periods";
import { formatDuration, fromGrams, fromMetres, paceOf } from "./units";

/* ---------- Up the side: round numbers in the unit people read ---------- */

const MAX_STEPS = 4;
/** At least this share of the highest value is shown, so a small change looks small. */
const LEAST_SPREAD = 0.1;

const powers = (bases: number[], from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => 10 ** (from + i)).flatMap((power) => bases.map((base) => base * power));

const MINUTE = 60;
const HOUR = 3_600;
const DURATION_STEPS = [5, 10, 15, 30, MINUTE, 2 * MINUTE, 5 * MINUTE, 10 * MINUTE, 15 * MINUTE, 30 * MINUTE, ...powers([1, 2, 5], 0, 4).map((hours) => hours * HOUR)];
const DECIMAL_STEPS = powers([1, 2, 5], -1, 7);
const WHOLE_STEPS = powers([1, 2, 5], 0, 7);

const STEPS: Record<Quantity, number[]> = { count: WHOLE_STEPS, weight: DECIMAL_STEPS, distance: DECIMAL_STEPS, speed: DECIMAL_STEPS, duration: DURATION_STEPS, pace: DURATION_STEPS };

/** The stored value in the unit it is read in, so that the marks fall on round miles and pounds too. */
function inUnit(value: number, quantity: Quantity, { weightUnit, distanceUnit }: Units): number {
  if (quantity === "weight") return fromGrams(value, weightUnit);
  if (quantity === "distance" || quantity === "speed") return fromMetres(value, distanceUnit);
  return quantity === "pace" ? paceOf(1_000, value, distanceUnit) : value;
}

/** Where the totals change their unit too. */
const HEAVY = 100_000;
function markLabel(value: number, step: number, top: number, quantity: Quantity, { weightUnit, distanceUnit }: Units): string {
  const number = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (quantity === "pace") return formatDuration(value);
  if (value === 0) return "0";
  if (quantity === "duration") {
    if (step % HOUR === 0) return `${number(value / HOUR)} h`;
    return step % MINUTE === 0 ? `${value / MINUTE} min` : formatDuration(value);
  }
  if (quantity === "distance") return `${number(value)} ${distanceUnit}`;
  if (quantity === "speed") return `${number(value)} ${distanceUnit === "km" ? "km/h" : "mph"}`;
  if (quantity === "count") return number(value);
  if (top < HEAVY) return `${number(value)} ${weightUnit}`;
  return `${number(value / 1_000)}${weightUnit === "kg" ? " t" : "K lb"}`;
}

export interface Axis {
  marks: { label: string; /** From 0 at the bottom of the chart to 1 at the top. */ at: number }[];
  place(value: number): number;
}

interface AxisOptions {
  quantity: Quantity;
  units: Units;
  /** Bars have to start at zero, or their lengths would lie. */
  fromZero?: boolean;
  /** For a pace, where less is better and belongs at the top. */
  flipped?: boolean;
}

export function axisFor(values: number[], { quantity, units, fromZero = false, flipped = false }: AxisOptions): Axis {
  const shown = values.map((value) => inUnit(value, quantity, units));
  const highest = Math.max(...shown);
  const middle = (highest + Math.min(...shown)) / 2;
  const spread = Math.max(highest - Math.min(...shown), highest * LEAST_SPREAD);
  const low = fromZero ? 0 : Math.max(0, middle - spread / 2);
  const high = fromZero ? highest : middle + spread / 2;

  const first = (step: number) => Math.floor(low / step);
  const last = (step: number) => Math.max(Math.ceil(high / step), first(step) + 1);
  const step = STEPS[quantity].find((s) => last(s) - first(s) <= MAX_STEPS) ?? STEPS[quantity].at(-1)!;
  const [bottom, top] = [first(step) * step, last(step) * step];

  const share = (value: number) => (flipped ? top - value : value - bottom) / (top - bottom);
  const marks = Array.from({ length: last(step) - first(step) + 1 }, (_, i) => (first(step) + i) * step);
  return {
    marks: marks.map((value) => ({ label: markLabel(value, step, top, quantity, units), at: share(value) })),
    place: (value) => share(inUnit(value, quantity, units)),
  };
}

/* ---------- Along the bottom: dates ---------- */

export interface DateMark {
  label: string;
  /** From 0 at the left to 1 at the right. */
  at: number;
}

const MAX_DATES = 4;
const YEAR_OF_MONTHS = 12;
const DAYS_IN_WEEK = 7;

/** Which bars get a label. All of them in a week or a year, and a few evenly spread ones where more would not fit. */
export function bucketLabels({ step, ranges }: Buckets): (string | null)[] {
  const isJanuary = (at: number) => new Date(at).getMonth() === 0;
  const year = (at: number) => String(new Date(at).getFullYear());
  const every = Math.ceil(ranges.length / MAX_DATES);
  return ranges.map(({ from }, i) => {
    if (step === "year") return year(from);
    if (step === "week") return i % every === 0 ? formatShortDay(from) : null;
    if (step === "day") return ranges.length === DAYS_IN_WEEK ? formatWeekday(from) : i % DAYS_IN_WEEK === 0 ? String(new Date(from).getDate()) : null;
    if (ranges.length === YEAR_OF_MONTHS && isJanuary(ranges[0]!.from)) return formatMonthLetter(from);
    if (ranges.length > YEAR_OF_MONTHS) return isJanuary(from) ? year(from) : null;
    // The year needs the room of the month before it.
    const isBeforeYear = i + 1 < ranges.length && isJanuary(ranges[i + 1]!.from);
    return isJanuary(from) ? year(from) : i % every === 0 && !isBeforeYear ? formatShortMonth(from) : null;
  });
}

const DAY_MS = 86_400_000;
/** Past this, a day and a month no longer say which year they belong to. */
const NEEDS_YEAR_DAYS = 330;
const MONTH_STEPS = [1, 2, 3, 6, 12, 24, 60];

function monthStarts(from: number, to: number): number[] {
  const starts: number[] = [];
  const first = new Date(from);
  for (let i = 1; ; i++) {
    const start = new Date(first.getFullYear(), first.getMonth() + i, 1);
    if (start.getTime() > to) return starts;
    starts.push(start.getTime());
  }
}

/** Dates to mark between two moments: month starts with their year over a long time, else days spread evenly. */
export function dateMarks(from: number, to: number): DateMark[] {
  if (to <= from) return [{ label: formatShortDay(from), at: 0.5 }];
  const place = (at: number) => (at - from) / (to - from);
  const days = (to - from) / DAY_MS;
  if (days > NEEDS_YEAR_DAYS) {
    const starts = monthStarts(from, to);
    const every = MONTH_STEPS.find((step) => starts.length / step <= MAX_DATES) ?? MONTH_STEPS.at(-1)!;
    return starts.filter((start) => (new Date(start).getFullYear() * YEAR_OF_MONTHS + new Date(start).getMonth()) % every === 0).map((start) => ({ label: formatShortMonthWithYear(start), at: place(start) }));
  }
  const gaps = Math.min(MAX_DATES - 1, Math.max(1, Math.floor(days)));
  const marks = Array.from({ length: gaps + 1 }, (_, i) => ({ label: formatShortDay(from + ((to - from) * i) / gaps), at: i / gaps }));
  return marks.filter(({ label }, i) => label !== marks[i - 1]?.label);
}
