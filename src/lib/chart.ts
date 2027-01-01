import { axisFor, bucketLabels, dateMarks, type Axis, type DateMark } from "./axis";
import { formatDay } from "./dates";
import type { Units } from "./figures";
import { bucketName, bucketsOf, isIn, type Period } from "./periods";
import { pointsOf, recordPoint, type Stat } from "./stats";
import { within, type Session } from "./totals";

/** A bar, or a point of a line. Both places run from 0 to 1: `x` from left to right, `y` from the bottom to the top. */
export interface ChartItem {
  name: string;
  value: number;
  text: string;
  x: number;
  y: number;
}

export interface ChartData {
  kind: Stat["chart"];
  items: ChartItem[];
  marks: Axis["marks"];
  dates: DateMark[];
  /** Which item holds the record of all time, if it is among them. */
  record: number | null;
}

function barsOf(stat: Stat, sessions: Session[], period: Period, units: Units): ChartData {
  const buckets = bucketsOf(period);
  const values = buckets.ranges.map((range) => stat.valueOf(within(sessions, range)) ?? 0);
  const axis = axisFor(values, { quantity: stat.quantity, units, fromZero: true });
  const middle = (i: number) => (i + 0.5) / values.length;
  return {
    kind: "bars",
    items: values.map((value, i) => ({ name: bucketName(buckets.step, buckets.ranges[i]!), value, text: stat.format(value, units), x: middle(i), y: axis.place(value) })),
    marks: axis.marks,
    dates: bucketLabels(buckets).flatMap((label, i) => (label ? [{ label, at: middle(i) }] : [])),
    record: null,
  };
}

function lineOf(stat: Stat, ever: Session[], period: Period, units: Units): ChartData {
  const all = pointsOf(ever, stat);
  const points = all.filter(({ at }) => isIn(period, at));
  const [from, to] = [points[0]!.at, points.at(-1)!.at];
  const axis = axisFor(points.map((point) => point.value), { quantity: stat.quantity, units, flipped: stat.lowerIsBetter });
  const record = recordPoint(all, stat);
  return {
    kind: "line",
    items: points.map(({ at, value }) => ({ name: formatDay(at), value, text: stat.format(value, units), x: to > from ? (at - from) / (to - from) : 0.5, y: axis.place(value) })),
    marks: axis.marks,
    dates: dateMarks(from, to),
    record: record && points.includes(record) ? points.indexOf(record) : null,
  };
}

/** What to draw for one figure in one period. Null when there is nothing to draw. `ever` must be newest first. */
export function chartOf(stat: Stat, ever: Session[], period: Period, units: Units): ChartData | null {
  if (!stat.valueOf(within(ever, period))) return null;
  return stat.chart === "bars" ? barsOf(stat, within(ever, period), period, units) : lineOf(stat, ever, period, units);
}
