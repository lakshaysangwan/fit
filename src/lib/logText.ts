import type { Exercise, Settings, WorkoutSet } from "@shared/schemas";
import { formatAgo } from "./dates";
import { isBlank } from "./editing";
import { activityOf, formatTotal, runTotal, type RunMode } from "./parts";
import { EMPTY_SET, formatSet, isSteady } from "./training";
import { formatDuration, formatSpeed } from "./units";

/** Runs, rides and the like, which are logged in parts instead of sets. */
export const isDistance = ({ metric }: Exercise) => metric === "distance_duration";

/** What still has to be filled in before a set can be logged, in words. Empty when it is ready. */
export function missingIn(set: WorkoutSet, { metric }: Exercise, mode: RunMode): string[] {
  const reps = set.reps ? [] : ["reps"];
  switch (metric) {
    case "weight_reps": {
      const load = set.plates === null ? "weight" : "plates";
      const hasLoad = set.weightG !== null || !!set.plates;
      return hasLoad ? reps : [load, ...reps];
    }
    case "reps":
      return reps;
    case "duration":
      return set.durationS ? [] : ["a time"];
    case "distance_duration":
      if (mode === "whole") return set.distanceM || set.durationS ? [] : ["distance or time"];
      return [...(set.topSpeedMPerH ? [] : ["speed"]), ...(set.durationS ? [] : ["time"])];
  }
}

/** A zero in a field that may stay empty means "none", and is not stored. */
export const tidySet = (set: WorkoutSet, { metric }: Exercise): WorkoutSet => ({
  ...set,
  weightG: metric === "reps" ? set.weightG || null : set.weightG,
  plates: set.plates || null,
  topSpeedMPerH: set.topSpeedMPerH || null,
});

/** What one line of an exercise is called: "set 2", "part 2", or "run" when it is the whole run. */
export function nameOfSet(exercise: Exercise, index: number, count: number, mode: RunMode): string {
  if (!isDistance(exercise)) return `set ${index + 1}`;
  return mode === "whole" && count === 1 ? activityOf(exercise.name) : `part ${index + 1}`;
}

export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What a line of the list says: "80 kg × 5", "12 km/h for 2:00". */
export function describeSet(set: WorkoutSet, { metric }: Exercise, units: Settings): string {
  if (set.doneAt === null && isBlank(set)) return "Not done yet";
  if (metric === "distance_duration" && isSteady(set)) return `${formatSpeed(set.topSpeedMPerH!, units.distanceUnit)} for ${formatDuration(set.durationS!)}`;
  return formatSet(set, metric, units);
}

/** "Last time: 70 kg × 8, 4 days ago". A run is compared with the whole run. */
export function describeLast(last: { at: number; sets: WorkoutSet[] } | null, index: number, exercise: Exercise, units: Settings): string {
  if (!last) return "First time in this app";
  const set = last.sets[index] ?? last.sets.at(-1) ?? EMPTY_SET;
  const what = isDistance(exercise) ? formatTotal(runTotal(last.sets), units.distanceUnit) : formatSet(set, exercise.metric, units);
  return `Last time: ${what}, ${formatAgo(last.at)}`;
}
