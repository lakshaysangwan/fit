import { formatDay, formatMonth, formatSpan } from "./dates";
import { startOfWeek } from "./training";

export const PERIOD_KINDS = ["week", "month", "year", "all"] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];

/** From the first moment up to, but not including, the last. */
export interface Range {
  from: number;
  to: number;
}

/** What the person picked. `on` is a moment inside the period; null means the one that holds today, whenever that is. */
export interface PeriodChoice {
  kind: PeriodKind;
  on: number | null;
}

export interface Period extends Range {
  kind: PeriodKind;
  isCurrent: boolean;
}

export type Step = "day" | "week" | "month" | "year";
export interface Buckets {
  step: Step;
  ranges: Range[];
}

/* ---------- Calendar ---------- */

// Everything here counts in calendar dates. Clock changes make days of 23 and 25 hours, so adding milliseconds would drift.

export const startOfDay = (at: number) => new Date(at).setHours(0, 0, 0, 0);

const startOf: Record<Step, (at: number) => number> = {
  day: startOfDay,
  week: (at) => startOfWeek(at).getTime(),
  month: (at) => new Date(new Date(at).getFullYear(), new Date(at).getMonth(), 1).getTime(),
  year: (at) => new Date(new Date(at).getFullYear(), 0, 1).getTime(),
};

const DAYS_PER: Partial<Record<Step, number>> = { day: 1, week: 7 };
const MONTHS_PER: Partial<Record<Step, number>> = { month: 1, year: 12 };

/** The start of the day, week, month or year that is `by` steps away from the one starting at `start`. */
function shift(step: Step, start: number, by: number): number {
  const date = new Date(start);
  return new Date(date.getFullYear(), date.getMonth() + by * (MONTHS_PER[step] ?? 0), date.getDate() + by * (DAYS_PER[step] ?? 0)).getTime();
}

const endOfDay = (at: number) => shift("day", startOfDay(at), 1);

/* ---------- The chosen period ---------- */

/** `firstAt` is the first workout ever, where "all time" begins. */
export function periodOf({ kind, on }: PeriodChoice, now: number, firstAt: number | null): Period {
  if (kind === "all") return { kind, from: startOfDay(Math.min(firstAt ?? now, now)), to: endOfDay(now), isCurrent: true };
  const from = startOf[kind](on ?? now);
  return { kind, from, to: shift(kind, from, 1), isCurrent: from === startOf[kind](now) };
}

/** The period before (-1) or after (1). Back at today's period, the choice follows the calendar again. */
export function stepPeriod(period: Period, by: -1 | 1, now: number): PeriodChoice {
  const { kind, from } = period;
  if (kind === "all") return { kind, on: null };
  const on = shift(kind, from, by);
  return { kind, on: on === startOf[kind](now) ? null : on };
}

export const hasEarlier = ({ kind, from }: Period, firstAt: number | null) => kind !== "all" && firstAt !== null && firstAt < from;

/** How many days of a running month or year it takes before comparing them means something. */
const LEAST_DAYS: Partial<Record<PeriodKind, number>> = { month: 3, year: 14 };

/** The day `date` falls on in an earlier month, or that month's last day when it is shorter. */
function sameDayIn(year: number, month: number, day: number): number {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, lastDay)).getTime();
}

/**
 * What to compare a period with: the one before it. While a period is still running, only the same days of the one
 * before count, as ten days of January can never beat all of December. Null while there are too few of them to say anything.
 */
export function rangeBefore({ kind, from, isCurrent }: Period, now: number): Range | null {
  if (kind === "all") return null;
  const start = shift(kind, from, -1);
  if (!isCurrent) return { from: start, to: from };
  if (shift("day", from, (LEAST_DAYS[kind] ?? 1) - 1) > now) return null;
  const today = new Date(now);
  const year = today.getFullYear();
  if (kind === "week") return { from: start, to: shift("day", startOfDay(now), -6) };
  const sameDay = kind === "month" ? sameDayIn(year, today.getMonth() - 1, today.getDate()) : sameDayIn(year - 1, today.getMonth(), today.getDate());
  return { from: start, to: endOfDay(sameDay) };
}

/* ---------- Words ---------- */

/** The last moment that still belongs to the range, as its end is the start of the next day. */
const lastMoment = ({ to }: Range) => to - 1;

/** "28 Dec – 3 Jan", "December 2026", "2026" or "All time". */
export function periodLabel(period: Period): string {
  if (period.kind === "all") return "All time";
  if (period.kind === "month") return formatMonth(period.from);
  if (period.kind === "year") return String(new Date(period.from).getFullYear());
  return formatSpan(period.from, lastMoment(period));
}

/** The same after other words: "Distance, all time". */
export const periodInLine = (period: Period) => (period.kind === "all" ? "all time" : periodLabel(period));

/** Finishes a sentence such as "No runs …". */
export function inPeriod(period: Period): string {
  if (period.kind === "all") return "so far";
  if (period.isCurrent) return `this ${period.kind}`;
  return period.kind === "week" ? `from ${periodLabel(period)}` : `in ${periodLabel(period)}`;
}

/** "1–10 Dec", or the whole period's name once it is over. */
export function rangeLabel(range: Range, { kind, isCurrent }: Period): string {
  if (isCurrent || kind === "week") return formatSpan(range.from, lastMoment(range));
  return periodLabel({ ...range, kind, isCurrent: false });
}

/** What a bar stands for: "Sat, 12 Dec", "7–13 Dec", "December 2026" or "2026". */
export function bucketName(step: Step, range: Range): string {
  if (step === "day") return formatDay(range.from);
  if (step === "week") return formatSpan(range.from, lastMoment(range));
  return step === "month" ? formatMonth(range.from) : String(new Date(range.from).getFullYear());
}

/* ---------- Bars of a chart ---------- */

/** Few enough to stay readable on a phone. */
const MAX_WEEK_BARS = 16;
const MAX_MONTH_BARS = 36;

function split(step: Step, { from, to }: Range): Buckets {
  const ranges: Range[] = [];
  for (let start = startOf[step](from); start < to; start = shift(step, start, 1)) ranges.push({ from: start, to: shift(step, start, 1) });
  return { step, ranges };
}

/** The parts a chart of this period is made of: days, months, or for all time whatever gives a readable number. */
export function bucketsOf(period: Period): Buckets {
  if (period.kind === "week" || period.kind === "month") return split("day", period);
  if (period.kind === "year") return split("month", period);
  const weeks = split("week", period);
  if (weeks.ranges.length <= MAX_WEEK_BARS) return weeks;
  const months = split("month", period);
  return months.ranges.length <= MAX_MONTH_BARS ? months : split("year", period);
}

export const isIn = ({ from, to }: Range, at: number) => at >= from && at < to;
