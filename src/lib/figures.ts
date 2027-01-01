import type { Metric, Settings, WorkoutSet } from "@shared/schemas";
import { outingOf, type Totals } from "./totals";
import { formatMeasure, formatSet, type Measure } from "./training";
import { formatDistance, formatDuration, formatMinutes, fromGrams, fromMetres, paceOf } from "./units";

export type Units = Pick<Settings, "weightUnit" | "distanceUnit">;

/** What a number is, whichever figure it belongs to. Decides how it is written and how a chart marks it out. */
export type Quantity = "count" | "weight" | "distance" | "duration" | "pace" | "speed";

export const QUANTITY_OF: Record<Measure, Quantity> = {
  oneRepMax: "weight",
  weight: "weight",
  plates: "count",
  addedWeight: "weight",
  reps: "count",
  duration: "duration",
  distance: "distance",
  pace: "pace",
  topSpeed: "speed",
};

/* ---------- Writing totals ---------- */

/** Keeps a value and its unit on one line. Only after a comma there is room to break. */
export const unbroken = (text: string) => text.replaceAll(/(?<!,) /g, "\u00a0");

const wholeNumber = (value: number) => Math.round(value).toLocaleString();
const upToOneDecimal = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 1 });

const HOUR_S = 3_600;
const SHORT_TIME_S = 600;
/** From here on, minutes are noise. */
const MANY_HOURS_S = 100 * HOUR_S;
function formatTotalTime(seconds: number): string {
  if (seconds === 0) return "0 min";
  return seconds < MANY_HOURS_S ? formatMinutes(seconds * 1_000) : `${wholeNumber(seconds / HOUR_S)} h`;
}

/** From here on, the unit changes so that the number still fits beside others on a phone. */
const LONG_WEIGHT = 100_000;
const SHORT_WEIGHT = 1_000;
function formatTotalWeight(grams: number, unit: Units["weightUnit"]): string {
  const weight = fromGrams(grams, unit);
  if (weight >= LONG_WEIGHT) return unit === "kg" ? `${upToOneDecimal(weight / 1_000)} t` : `${wholeNumber(weight / 1_000)}K lb`;
  return `${weight < SHORT_WEIGHT ? upToOneDecimal(weight) : wholeNumber(weight)} ${unit}`;
}

const FAR = 100;
function formatTotalDistance(metres: number, unit: Units["distanceUnit"]): string {
  const distance = fromMetres(metres, unit);
  return distance < FAR ? formatDistance(metres, unit) : `${distance < FAR * 10 ? upToOneDecimal(distance) : wholeNumber(distance)} ${unit}`;
}

/* ---------- Figures that add up ---------- */

export type SumKey = "workouts" | "outings" | "trained" | "lifted" | "distance" | "sets" | "reps" | "duration";

interface Sum {
  label: string;
  quantity: Quantity;
  of(totals: Totals): number;
  format(value: number, units: Units): string;
}

export const SUMS: Record<SumKey, Sum> = {
  workouts: { label: "Workouts", quantity: "count", of: (t) => t.workouts, format: wholeNumber },
  outings: { label: "Runs", quantity: "count", of: (t) => t.outings, format: wholeNumber },
  trained: { label: "Time", quantity: "duration", of: (t) => t.trainedS, format: formatTotalTime },
  lifted: { label: "Total weight lifted", quantity: "weight", of: (t) => t.liftedG, format: (v, { weightUnit }) => formatTotalWeight(v, weightUnit) },
  distance: { label: "Distance", quantity: "distance", of: (t) => t.distanceM, format: (v, { distanceUnit }) => formatTotalDistance(v, distanceUnit) },
  sets: { label: "Sets", quantity: "count", of: (t) => t.sets, format: wholeNumber },
  reps: { label: "Reps", quantity: "count", of: (t) => t.reps, format: wholeNumber },
  // A few planks are best read to the second, a month of running is not.
  duration: { label: "Time", quantity: "duration", of: (t) => t.durationS, format: (v) => (v > 0 && v < SHORT_TIME_S ? formatDuration(v) : formatTotalTime(v)) },
};

export const OVERALL_SUMS: readonly SumKey[] = ["trained", "workouts", "lifted", "distance"];

const SUMS_FOR: Record<Metric, readonly SumKey[]> = {
  weight_reps: ["lifted", "workouts", "sets", "reps"],
  reps: ["reps", "workouts", "sets"],
  duration: ["duration", "workouts", "sets"],
  distance_duration: ["distance", "workouts", "duration"],
};

/** The figures worth showing for an exercise. Runs, walks and rides are counted one by one, not by workout. */
export const sumsFor = (metric: Metric, exerciseId: string): SumKey[] =>
  SUMS_FOR[metric].map((key) => (key === "workouts" && metric === "distance_duration" && outingOf(exerciseId) ? "outings" : key));

const OUTINGS = { run: ["run", "runs"], walk: ["walk", "walks"], ride: ["ride", "rides"] } as const;

/** "8 runs", "1 workout". */
export function countOf(totals: Totals, exerciseId: string): string {
  const outing = outingOf(exerciseId);
  const count = outing ? totals.outings : totals.workouts;
  const [one, many] = outing ? OUTINGS[outing] : ["workout", "workouts"];
  return `${wholeNumber(count)} ${count === 1 ? one : many}`;
}

export function labelOf(key: SumKey, exerciseId = ""): string {
  const outing = key === "outings" && outingOf(exerciseId);
  if (!outing) return SUMS[key].label;
  const [, many] = OUTINGS[outing];
  return many.charAt(0).toUpperCase() + many.slice(1);
}

const METRES_PER_KM = 1_000;
const FIGURES_SHOWN = 3;

/** "+3.2 km" or "−2". */
export function formatChange(key: SumKey, change: number, units: Units): string {
  const size = SUMS[key].format(Math.abs(change), units);
  return change === 0 ? "No change" : `${change > 0 ? "+" : "−"}${size}`;
}

/** Changes of a pace, which is stored in seconds per kilometre. */
export function formatPaceChange(change: number, { distanceUnit }: Units): string {
  const seconds = Math.round(paceOf(METRES_PER_KM, Math.abs(change), distanceUnit));
  if (seconds === 0) return "No change";
  return `${formatDuration(seconds)} ${change < 0 ? "faster" : "slower"}`;
}

/* ---------- A whole workout ---------- */

const countOfSets = (sets: number) => `${wholeNumber(sets)} ${sets === 1 ? "set" : "sets"}`;

/** The one number that tells a workout from the others: how far it went, or how many sets it had. */
export function keyFigure(totals: Totals, units: Units): string {
  const isAllDistance = totals.distanceM > 0 && totals.reps === 0;
  return isAllDistance ? SUMS.distance.format(totals.distanceM, units) : countOfSets(totals.sets);
}

/** A set, or a whole run with its average pace. */
export function formatEffort(effort: WorkoutSet, metric: Metric, units: Units): string {
  const text = formatSet(effort, metric, units);
  const pace = metric === "distance_duration" && effort.distanceM && effort.durationS ? (effort.durationS * METRES_PER_KM) / effort.distanceM : null;
  return pace === null ? text : `${text}, ${formatMeasure(pace, "pace", units)}`;
}

const isSameLoad = (a: WorkoutSet | undefined, b: WorkoutSet) => !!a && (b.weightG !== null || b.plates !== null) && a.weightG === b.weightG && a.plates === b.plates;

/** "90 kg × 8, 8, 7 · 85 kg × 8": sets in a row with the same weight share it. */
export function formatEfforts(efforts: WorkoutSet[], metric: Metric, units: Units): string {
  return efforts.reduce((line, effort, i) => {
    if (isSameLoad(efforts[i - 1], effort)) return `${line}, ${effort.reps ?? "–"}`;
    const gap = metric === "weight_reps" ? " · " : ", ";
    return `${line}${i ? gap : ""}${unbroken(formatEffort(effort, metric, units))}`;
  }, "");
}

/** The three figures that sum up a workout that was just finished. */
export function workoutFigures(totals: Totals, units: Units): { label: string; value: string }[] {
  const figures = [
    { label: "Time", value: SUMS.trained.format(totals.trainedS, units) },
    totals.liftedG > 0 && { label: SUMS.lifted.label, value: SUMS.lifted.format(totals.liftedG, units) },
    totals.distanceM > 0 && { label: SUMS.distance.label, value: SUMS.distance.format(totals.distanceM, units) },
    totals.pace !== null && { label: "Average pace", value: formatMeasure(totals.pace, "pace", units) },
    { label: SUMS.sets.label, value: SUMS.sets.format(totals.sets, units) },
    totals.reps > 0 && { label: SUMS.reps.label, value: SUMS.reps.format(totals.reps, units) },
  ];
  return figures.filter((figure) => !!figure).slice(0, FIGURES_SHOWN);
}

/** "12,450 kg", "42.3 km", or the sets when nothing else can be added up. For a line of text about one exercise. */
export function amountOf(totals: Totals, metric: Metric, units: Units): string {
  const key = SUMS_FOR[metric][0]!;
  const value = SUMS[key].of(totals);
  if (!value) return countOfSets(totals.sets);
  return key === "reps" ? `${wholeNumber(value)} reps` : SUMS[key].format(value, units);
}

/* ---------- Bests, as shown in lists ---------- */

/** What someone really did, never an estimate: the heaviest weight lifted, the longest run, the most reps. */
const SHOWN_FIRST: Record<Metric, readonly Measure[]> = {
  weight_reps: ["weight", "plates"],
  reps: ["reps"],
  duration: ["duration"],
  distance_duration: ["distance", "duration"],
};
const SHORT_LABEL: Partial<Record<Measure, string>> = { weight: "Heaviest", plates: "Most plates", reps: "Most reps", duration: "Longest", distance: "Longest" };

export function realBest(bests: Partial<Record<Measure, number>>, metric: Metric, units: Units): { measure: Measure; label: string; text: string } | null {
  const measure = SHOWN_FIRST[metric].find((m) => bests[m] !== undefined);
  return measure ? { measure, label: SHORT_LABEL[measure] ?? "", text: formatMeasure(bests[measure]!, measure, units) } : null;
}
