import type { WorkoutSet } from "@shared/schemas";
import { distanceAt, isSteady } from "./training";
import { formatDistance, formatDuration, formatSpeed, paceOf, type DistanceUnit } from "./units";

/** A run is written down as a whole, or in parts that each have a speed of their own. */
export type RunMode = "whole" | "parts";

/** What people call it, for buttons such as "Log run". Checked in order, so a fan bike is not a run. */
const ACTIVITIES: [RegExp, string][] = [
  [/swim/i, "swim"],
  [/bike|cycl/i, "ride"],
  [/row/i, "row"],
  [/\b(run|running|runs|runner|jog|jogging|sprints?|treadmill)\b/i, "run"],
  [/\b(walk|walking|hike|hiking|rucking)\b/i, "walk"],
];
const WALK_ON_TREADMILL = /^walk/i;

/** "run" for "Run (Treadmill)", and "activity" for anything without a word of its own. */
export function activityOf(exerciseName: string): string {
  if (WALK_ON_TREADMILL.test(exerciseName)) return "walk";
  return ACTIVITIES.find(([pattern]) => pattern.test(exerciseName))?.[1] ?? "activity";
}

/** "Run (Outdoor)" as the name "Run" and the place "Outdoor", for where there is room to show them apart. */
export function nameAndPlace(exerciseName: string): { name: string; place: string | null } {
  const [, name, place] = /^(.+) \((Outdoor|Treadmill)\)$/.exec(exerciseName) ?? [];
  return name && place ? { name, place } : { name: exerciseName, place: null };
}

/** A part held at one speed. Its distance follows, so nobody has to work it out. */
export const partAt = (topSpeedMPerH: number | null, durationS: number | null) => ({
  topSpeedMPerH,
  durationS,
  distanceM: topSpeedMPerH === null || durationS === null ? null : distanceAt(topSpeedMPerH, durationS),
});

export interface RunTotal {
  distanceM: number;
  durationS: number;
}

/** Parts put together as one run. */
export function addUp(parts: WorkoutSet[]): RunTotal {
  const sum = (key: keyof RunTotal) => parts.reduce((total, part) => total + (part[key] ?? 0), 0);
  return { distanceM: sum("distanceM"), durationS: sum("durationS") };
}

/** Everything done so far as one run. */
export const runTotal = (sets: WorkoutSet[]): RunTotal => addUp(sets.filter((set) => set.doneAt !== null));

/** "1.37 km in 10:00" */
export function formatTotal({ distanceM, durationS }: RunTotal, unit: DistanceUnit): string {
  return [distanceM > 0 && formatDistance(distanceM, unit), durationS > 0 && formatDuration(durationS)].filter(Boolean).join(" in ");
}

/**
 * The part to offer next: the same one as last time if that run was in parts too. Otherwise the one before the last
 * part, because fast and slow take turns.
 */
export function nextPart(sets: WorkoutSet[], lastTime: WorkoutSet[]): WorkoutSet | undefined {
  const sameAsLastTime = lastTime[sets.length];
  if (sameAsLastTime && isSteady(sameAsLastTime)) return sameAsLastTime;
  return sets.at(-2) ?? sets.at(-1);
}

/** "5:36 /km · 10.7 km/h", or null while the distance or the time is missing. */
export function formatAverage({ distanceM, durationS }: Pick<WorkoutSet, "distanceM" | "durationS">, unit: DistanceUnit): string | null {
  if (!distanceM || !durationS) return null;
  const speed = distanceM / (durationS / 3_600);
  return `${formatDuration(paceOf(distanceM, durationS, unit))} /${unit} · ${formatSpeed(speed, unit)}`;
}
