import type { Metric, Routine, Settings, Workout, WorkoutEntry, WorkoutSet } from "@shared/schemas";
import { formatDistance, formatDuration, formatRoughWeight, formatSpeed, formatWeight, paceOf } from "./units";

export type Saved<T> = T & { id: string };
type Units = Pick<Settings, "weightUnit" | "distanceUnit">;

export const EMPTY_SET: WorkoutSet = { weightG: null, plates: null, reps: null, durationS: null, distanceM: null, topSpeedMPerH: null, doneAt: null };

/* ---------- Sets ---------- */

/** Whether the numbers an exercise needs are filled in, so the set can be logged. */
export function isLoggable(set: WorkoutSet, metric: Metric): boolean {
  switch (metric) {
    case "weight_reps":
      return (set.weightG !== null || !!set.plates) && !!set.reps;
    case "reps":
      return !!set.reps;
    case "duration":
      return !!set.durationS;
    case "distance_duration":
      return !!set.durationS || !!set.distanceM;
  }
}

const formatPlates = (count: number) => `${count} ${count === 1 ? "plate" : "plates"}`;

function formatLoad({ weightG, plates }: WorkoutSet, unit: Units["weightUnit"]): string {
  if (weightG !== null) return formatWeight(weightG, unit);
  return plates === null ? "–" : formatPlates(plates);
}

export function formatSet(set: WorkoutSet, metric: Metric, units: Units): string {
  const parts: string[] = [];
  if (metric === "weight_reps") return `${formatLoad(set, units.weightUnit)} × ${set.reps ?? "–"}`;
  if (metric === "reps") {
    if (set.weightG) return `+${formatWeight(set.weightG, units.weightUnit)} × ${set.reps ?? "–"}`;
    return set.reps === null ? "–" : `${set.reps} reps`;
  }
  if (metric === "distance_duration" && set.distanceM) parts.push(formatDistance(set.distanceM, units.distanceUnit));
  if (set.durationS) parts.push(formatDuration(set.durationS));
  const text = parts.join(" in ") || "–";
  return set.topSpeedMPerH && metric === "distance_duration" ? `${text}, ${isSteady(set) ? "at" : "top"} ${formatSpeed(set.topSpeedMPerH, units.distanceUnit)}` : text;
}

const doneSets = (entry: WorkoutEntry) => entry.sets.filter((s) => s.doneAt !== null);

const SECONDS_PER_HOUR = 3_600;
export const distanceAt = (metresPerHour: number, seconds: number) => Math.round((metresPerHour * seconds) / SECONDS_PER_HOUR);

/** A part of a run held at one speed, such as 2 minutes at 12 km/h. Its distance follows from its speed and time. */
export const isSteady = ({ topSpeedMPerH, durationS, distanceM }: WorkoutSet) =>
  topSpeedMPerH !== null && durationS !== null && distanceM !== null && distanceM === distanceAt(topSpeedMPerH, durationS);

/** The fastest speed reached belongs to the run it was read from, so only a steady part's speed is offered again. */
const asPlan = (set: WorkoutSet): WorkoutSet => ({ ...set, topSpeedMPerH: isSteady(set) ? set.topSpeedMPerH : null, doneAt: null });

/** The sets to offer: each one filled in from the same set last time. */
export function planSets(last: WorkoutSet[], count: number): WorkoutSet[] {
  return Array.from({ length: count }, (_, i) => asPlan(last[i] ?? last.at(-1) ?? EMPTY_SET));
}

/* ---------- Workouts ---------- */

export const newestFirst = (a: Workout, b: Workout) => b.startedAt - a.startedAt;

/** What was done the last time this exercise came up. `finished` must be newest first. */
export function lastSession(finished: Saved<Workout>[], exerciseId: string): { at: number; sets: WorkoutSet[] } | null {
  for (const workout of finished) {
    const sets = workout.entries.filter((e) => e.exerciseId === exerciseId).flatMap(doneSets);
    if (sets.length) return { at: workout.startedAt, sets };
  }
  return null;
}

/** When a workout in progress began. A run written down afterwards began before the app was opened. */
function realStart({ startedAt, finishedAt }: Workout, sets: WorkoutSet[], now: number): number {
  if (finishedAt !== null) return startedAt;
  const timedMs = sets.reduce((sum, set) => sum + (set.durationS ?? 0) * 1_000, 0);
  return Math.min(startedAt, now - timedMs);
}

/** Keeps only what was actually done. Null when nothing was, so an empty workout is never saved. */
export function finishWorkout(workout: Workout, now: number): Workout | null {
  const entries = workout.entries.map(({ id, exerciseId, sets }) => ({ id, exerciseId, sets: sets.filter((s) => s.doneAt !== null) })).filter((e) => e.sets.length > 0);
  if (!entries.length) return null;
  return { ...workout, entries, startedAt: realStart(workout, entries.flatMap((e) => e.sets), now), finishedAt: now };
}

export const countDone = (workout: Workout) => workout.entries.reduce((n, e) => n + doneSets(e).length, 0);

/** The routine done longest ago, so Push, Pull, Legs rotates by itself. Never-done routines come first, in order. */
export function nextRoutine(routines: Saved<Routine>[], finished: Saved<Workout>[]): { routine: Saved<Routine>; lastAt: number | null } | null {
  const candidates = routines
    .filter((r) => r.items.length > 0)
    .map((routine) => ({ routine, lastAt: finished.find((w) => w.routineId === routine.id)?.startedAt ?? null }));
  candidates.sort((a, b) => (a.lastAt ?? 0) - (b.lastAt ?? 0) || a.routine.sort - b.routine.sort);
  return candidates[0] ?? null;
}

/* ---------- Weeks ---------- */

/** Midnight on the Monday of this week, in local time. */
export function startOfWeek(now: number): Date {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  // Again, because a day whose clocks skip midnight starts at 1:00, and that hour would carry over to Monday.
  date.setHours(0, 0, 0, 0);
  return date;
}

export function weekSummary(finished: Workout[], now: number): { days: boolean[]; workouts: number; activeMs: number } {
  const start = startOfWeek(now);
  const thisWeek = finished.filter((w) => w.startedAt >= start.getTime());
  const days = Array.from({ length: 7 }, () => false);
  for (const workout of thisWeek) days[(new Date(workout.startedAt).getDay() + 6) % 7] = true;
  return { days, workouts: thisWeek.length, activeMs: thisWeek.reduce((sum, w) => sum + ((w.finishedAt ?? w.startedAt) - w.startedAt), 0) };
}

/* ---------- Progress ---------- */

/** Epley's formula. Beyond 12 reps it overestimates, so those sets do not count towards it. */
const MAX_REPS_FOR_ESTIMATE = 12;
export function oneRepMax(set: WorkoutSet): number | null {
  if (!set.weightG || !set.reps || set.reps > MAX_REPS_FOR_ESTIMATE) return null;
  return set.reps === 1 ? set.weightG : Math.round(set.weightG * (1 + set.reps / 30));
}

/** Short bursts would win every pace record, so pace needs at least a kilometre. */
const MIN_PACE_DISTANCE_M = 1_000;
const paceOfSet = (set: WorkoutSet): number | null =>
  set.distanceM && set.durationS && set.distanceM >= MIN_PACE_DISTANCE_M ? paceOf(set.distanceM, set.durationS, "km") : null;

export const MEASURES = {
  oneRepMax: { label: "Estimated 1-rep max", of: oneRepMax, lowerIsBetter: false },
  weight: { label: "Heaviest weight", of: (s: WorkoutSet) => s.weightG || null, lowerIsBetter: false },
  plates: { label: "Most plates", of: (s: WorkoutSet) => s.plates || null, lowerIsBetter: false },
  addedWeight: { label: "Heaviest added weight", of: (s: WorkoutSet) => s.weightG || null, lowerIsBetter: false },
  reps: { label: "Most reps", of: (s: WorkoutSet) => s.reps || null, lowerIsBetter: false },
  duration: { label: "Longest time", of: (s: WorkoutSet) => s.durationS || null, lowerIsBetter: false },
  distance: { label: "Longest distance", of: (s: WorkoutSet) => s.distanceM || null, lowerIsBetter: false },
  pace: { label: "Best average pace", of: paceOfSet, lowerIsBetter: true },
  topSpeed: { label: "Top speed", of: (s: WorkoutSet) => s.topSpeedMPerH || null, lowerIsBetter: false },
} as const;
export type Measure = keyof typeof MEASURES;

/** What counts as progress for each kind of exercise, most telling first. */
export const MEASURES_FOR: Record<Metric, readonly Measure[]> = {
  weight_reps: ["oneRepMax", "weight", "plates"],
  reps: ["reps", "addedWeight"],
  duration: ["duration"],
  distance_duration: ["distance", "pace", "topSpeed", "duration"],
};

export function formatMeasure(value: number, measure: Measure, units: Units): string {
  if (measure === "oneRepMax") return formatRoughWeight(value, units.weightUnit);
  if (measure === "weight" || measure === "addedWeight") return formatWeight(value, units.weightUnit);
  if (measure === "plates") return formatPlates(value);
  if (measure === "reps") return `${value} reps`;
  if (measure === "duration") return formatDuration(value);
  if (measure === "topSpeed") return formatSpeed(value, units.distanceUnit);
  if (measure === "distance") return formatDistance(value, units.distanceUnit);
  return `${formatDuration(paceOf(1_000, value, units.distanceUnit))} /${units.distanceUnit}`;
}

function bestOf(sets: WorkoutSet[], measure: Measure): number | null {
  const { of, lowerIsBetter } = MEASURES[measure];
  const values = sets.map(of).filter((v) => v !== null);
  if (!values.length) return null;
  return lowerIsBetter ? Math.min(...values) : Math.max(...values);
}

/** Every logged set of one exercise. */
export const setsOf = (workouts: Workout[], exerciseId: string) =>
  workouts.flatMap((w) => w.entries.filter((e) => e.exerciseId === exerciseId).flatMap(doneSets));

const sumOf = (parts: WorkoutSet[], key: "distanceM" | "durationS") => parts.reduce((sum, part) => sum + (part[key] ?? 0), 0) || null;

/** The parts of one run as a single run. Left apart when some miss a distance or a time, as their sum would be wrong. */
function joinParts(parts: WorkoutSet[]): WorkoutSet[] {
  const [first] = parts;
  const isAlike = (part: WorkoutSet) => !part.distanceM === !first?.distanceM && !part.durationS === !first?.durationS;
  if (!first || !parts.every(isAlike)) return parts;
  const topSpeed = Math.max(...parts.map((part) => part.topSpeedMPerH ?? 0)) || null;
  return [{ ...first, distanceM: sumOf(parts, "distanceM"), durationS: sumOf(parts, "durationS"), topSpeedMPerH: topSpeed, doneAt: parts.at(-1)!.doneAt }];
}

/** What counts as one attempt at a record: a set, or for running and the like the whole run, however many parts it has. */
export function effortsOf(workouts: Workout[], exerciseId: string, metric: Metric): WorkoutSet[] {
  if (metric !== "distance_duration") return setsOf(workouts, exerciseId);
  return workouts.flatMap((w) => w.entries.filter((e) => e.exerciseId === exerciseId).flatMap((e) => joinParts(doneSets(e))));
}

/** Give it the result of `effortsOf`. */
export function bests(sets: WorkoutSet[], metric: Metric): { measure: Measure; value: number }[] {
  return MEASURES_FOR[metric].flatMap((measure) => {
    const value = bestOf(sets, measure);
    return value === null ? [] : [{ measure, value }];
  });
}

/** The first record this effort breaks. Needs something to beat: a first-ever one is not a record. Give it results of `effortsOf`. */
export function brokenRecord(set: WorkoutSet, earlier: WorkoutSet[], metric: Metric): Measure | null {
  // A heavier weight is the clearer news, so it is announced ahead of the estimate it also raises.
  const order = metric === "weight_reps" ? (["weight", "oneRepMax", "plates"] as const) : MEASURES_FOR[metric];
  for (const measure of order) {
    const { of, lowerIsBetter } = MEASURES[measure];
    const value = of(set);
    const previous = bestOf(earlier, measure);
    if (value !== null && previous !== null && (lowerIsBetter ? value < previous : value > previous)) return measure;
  }
  return null;
}

/** One point per workout, oldest first. `finished` must be newest first. */
export function trend(finished: Saved<Workout>[], exerciseId: string, metric: Metric, measure: Measure): { at: number; value: number }[] {
  return finished
    .flatMap((workout) => {
      const value = bestOf(effortsOf([workout], exerciseId, metric), measure);
      return value === null ? [] : [{ at: workout.startedAt, value }];
    })
    .reverse();
}

/** Exercises with history, most recently done first. */
export function trainedExercises(finished: Saved<Workout>[]): { exerciseId: string; lastAt: number; sessions: number }[] {
  const seen = new Map<string, { exerciseId: string; lastAt: number; sessions: number }>();
  for (const workout of finished) {
    for (const exerciseId of new Set(workout.entries.map((e) => e.exerciseId))) {
      const found = seen.get(exerciseId);
      if (found) found.sessions++;
      else seen.set(exerciseId, { exerciseId, lastAt: workout.startedAt, sessions: 1 });
    }
  }
  return [...seen.values()];
}
