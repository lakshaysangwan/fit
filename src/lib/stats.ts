import type { Metric } from "@shared/schemas";
import { formatDay } from "./dates";
import { formatChange, formatPaceChange, labelOf, OVERALL_SUMS, QUANTITY_OF, SUMS, sumsFor, type Quantity, type SumKey, type Units } from "./figures";
import { bestsOf, changeFrom, totalsOf, type Session } from "./totals";
import { formatMeasure, MEASURES, type Measure } from "./training";

/** One figure of a period: how to work it out, how to write it, and which chart suits it. */
export interface Stat {
  id: string;
  label: string;
  quantity: Quantity;
  /** Amounts add up, so each day gets a bar. Bests and averages do not, so each workout gets a point on a line. */
  chart: "bars" | "line";
  lowerIsBetter: boolean;
  /** Null when nothing was logged that could say. */
  valueOf(sessions: Session[]): number | null;
  format(value: number, units: Units): string;
  /** "+3.2 km", "0:12 faster" */
  formatChange(change: number, units: Units): string;
  /** What to say in place of a number that was never entered. */
  missing?: string;
}

const sumStat = (key: SumKey, exerciseId?: string): Stat => ({
  id: `sum:${key}`,
  label: labelOf(key, exerciseId),
  quantity: SUMS[key].quantity,
  chart: "bars",
  lowerIsBetter: false,
  valueOf: (sessions) => SUMS[key].of(totalsOf(sessions)),
  format: SUMS[key].format,
  formatChange: (change, units) => formatChange(key, change, units),
});

export const bestId = (measure: Measure) => `best:${measure}`;

const bestStat = (measure: Measure): Stat => {
  const { label, lowerIsBetter } = MEASURES[measure];
  const format = (value: number, units: Units) => formatMeasure(value, measure, units);
  return {
    id: bestId(measure),
    label,
    quantity: QUANTITY_OF[measure],
    chart: "line",
    lowerIsBetter,
    valueOf: (sessions) => bestsOf(sessions)[measure] ?? null,
    format,
    formatChange: (change, units) => (measure === "pace" ? formatPaceChange(change, units) : `${change < 0 ? "−" : "+"}${format(Math.abs(change), units)}`),
  };
};

const AVERAGE_PACE: Stat = {
  ...bestStat("pace"),
  id: "average:pace",
  label: "Average pace",
  valueOf: (sessions) => totalsOf(sessions).pace,
};
/** Distance and time only give an average, so without a speed read from a treadmill or watch there is nothing to show. */
const TOP_SPEED: Stat = { ...bestStat("topSpeed"), missing: "None entered" };

/* ---------- Which figures belong to what ---------- */

/** The most telling bests of each kind of exercise. What was really lifted comes before what it is estimated to be worth. */
const BESTS: Record<Metric, readonly Stat[]> = {
  weight_reps: [bestStat("weight"), bestStat("plates"), bestStat("oneRepMax")],
  reps: [bestStat("reps"), bestStat("addedWeight")],
  duration: [bestStat("duration")],
  distance_duration: [AVERAGE_PACE, bestStat("distance"), bestStat("pace"), TOP_SPEED],
};

/** Every figure this exercise could have. Distances are about how much, everything else about how well. */
function allStats(metric: Metric, exerciseId: string): Stat[] {
  const sums = sumsFor(metric, exerciseId).map((key) => sumStat(key, exerciseId));
  return metric === "distance_duration" ? [...sums, ...BESTS[metric]] : [...BESTS[metric], ...sums];
}

const hasValue = (stat: Stat, sessions: Session[]) => !!stat.valueOf(sessions);
/** Leaves out what was never logged at all. It looks at everything ever done, so tiles stay put when the period changes. */
const everUsed = (stats: Stat[], ever: Session[]) => stats.filter((stat) => !!stat.missing || hasValue(stat, ever));

export const statsFor = (metric: Metric, exerciseId: string, ever: Session[]): Stat[] => everUsed(allStats(metric, exerciseId), ever);
export const overallStats = (ever: Session[]): Stat[] => everUsed(OVERALL_SUMS.map((key) => sumStat(key)), ever);

/** The figure to start with: the first that has something to show in this period. */
export const firstStat = (stats: Stat[], sessions: Session[]): Stat | undefined => stats.find((stat) => hasValue(stat, sessions)) ?? stats[0];

/** What the figures on screen do not say by themselves. `now` is the period, `ever` all there is. */
export function notesFor(stats: Stat[], now: Session[], ever: Session[]): string[] {
  const has = (id: string) => stats.some((stat) => stat.id === id);
  const { setsInPlates } = totalsOf(now);
  const notes: string[] = [];
  if (has("sum:lifted") && setsInPlates > 0) {
    const sets = setsInPlates === 1 ? "1 set logged in plates, as its" : `${setsInPlates} sets logged in plates, as their`;
    notes.push(`Total weight lifted leaves out ${sets} weight is not known.`);
  }
  if (has(bestId("oneRepMax"))) notes.push("The 1-rep max is an estimate, worked out from your best set of 12 reps or fewer.");
  if (has(TOP_SPEED.id) && !hasValue(TOP_SPEED, ever)) notes.push("Distance and time only give an average. To see your top speed, enter it from the treadmill or your watch when you log a run.");
  return notes;
}

/* ---------- Comparing and plotting ---------- */

const SAME = "Same";

/** "+3.2 km", or "Same" when the change is too small to show. Null when there is nothing to compare with. */
export function changeText(stat: Stat, now: Session[], before: Session[], units: Units): string | null {
  const change = changeFrom(stat.valueOf(before), stat.valueOf(now));
  if (change === null) return null;
  return stat.format(Math.abs(change), units) === stat.format(0, units) ? SAME : stat.formatChange(change, units);
}

/** "+3.2 km compared with 1–10 Dec" */
export function comparison(change: string | null, beforeLabel: string): string | null {
  if (change === null) return null;
  return change === SAME ? `Same as ${beforeLabel}` : `${change} compared with ${beforeLabel}`;
}

export interface Point {
  at: number;
  value: number;
  workoutId: string;
}

/** One point per session that has this figure, oldest first. `sessions` must be newest first. */
export const pointsOf = (sessions: Session[], stat: Stat): Point[] =>
  sessions
    .flatMap((session) => {
      const value = stat.valueOf([session]);
      return value === null ? [] : [{ at: session.at, value, workoutId: session.workout.id }];
    })
    .reverse();

/**
 * "Last time 80 kg, +25 kg since Mon, 23 Mar": where the line of a chart ends, and how far that is from where it starts.
 * Null for amounts, which have bars, and until there are two points. `points` must be oldest first.
 */
export function trendText(points: Point[], stat: Stat, units: Units): string | null {
  const [first, last] = [points[0], points.at(-1)];
  if (stat.chart !== "line" || !first || !last || first === last) return null;
  const change = last.value - first.value;
  const isSame = stat.format(Math.abs(change), units) === stat.format(0, units);
  return `Last time ${stat.format(last.value, units)}, ${isSame ? "the same as on" : `${stat.formatChange(change, units)} since`} ${formatDay(first.at)}`;
}

const isBest = ({ id }: Stat) => id.startsWith("best:");
export const bestStats = (stats: Stat[]) => stats.filter(isBest);

/** The first time the best value was reached. */
export function bestPoint(points: Point[], { lowerIsBetter }: Stat): Point | null {
  if (!points.length) return null;
  const isBetter = (a: Point, b: Point) => (lowerIsBetter ? a.value < b.value : a.value > b.value);
  return points.reduce((held, point) => (isBetter(point, held) ? point : held));
}

/** Where the record stands. Null when nothing was ever beaten, as a first time is not a record, and for averages. */
export function recordPoint(points: Point[], stat: Stat): Point | null {
  const best = isBest(stat) ? bestPoint(points, stat) : null;
  return best === points[0] ? null : best;
}
