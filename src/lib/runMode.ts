import type { Metric, Workout, WorkoutEntry, WorkoutSet } from "@shared/schemas";
import { addSet } from "./editing";
import { addUp, nextPart, type RunMode } from "./parts";
import { remembered } from "./remembered";
import { EMPTY_SET, isSteady } from "./training";

type RunModes = Record<string, RunMode>;

const chosen = remembered<RunModes>("fit.runModes", {});

export const useRunModes = chosen.use;
export const chooseRunMode = (entryId: string, mode: RunMode) => chosen.set({ ...chosen.get(), [entryId]: mode });

/** How this run is written down: as chosen for it, or else like last time. */
export const runModeOf = ({ id, sets }: WorkoutEntry, modes: RunModes): RunMode => modes[id] ?? (sets.some(isSteady) ? "parts" : "whole");

const isStarted = ({ sets }: WorkoutEntry) => sets.some((set) => set.doneAt !== null);

/**
 * The run as it is offered: last time's parts as one run when it is written down as a whole, and a blank first part when
 * last time was a whole. Once something is logged there is nothing left to choose, so the run stays as it is.
 */
export function offeredRun(entry: WorkoutEntry, mode: RunMode): WorkoutEntry {
  const wasInParts = entry.sets.some(isSteady);
  if (isStarted(entry) || (mode === "parts") === wasInParts) return entry;
  if (mode === "parts") return { ...entry, sets: [EMPTY_SET] };
  const { distanceM, durationS } = addUp(entry.sets);
  return { ...entry, sets: [{ ...EMPTY_SET, distanceM: distanceM || null, durationS: durationS || null }] };
}

export function withOfferedRuns<T extends Workout>(workout: T, modes: RunModes, metricOf: (exerciseId: string) => Metric): T {
  const entries = workout.entries.map((entry) => (metricOf(entry.exerciseId) === "distance_duration" ? offeredRun(entry, runModeOf(entry, modes)) : entry));
  return { ...workout, entries };
}

/** Offers one more part after each, until the run has as many as last time. A run written down as a whole has no more to come. */
export function withNextPart(workout: Workout, entryId: string, mode: RunMode, lastTime: WorkoutSet[]): Workout {
  const sets = workout.entries.find((entry) => entry.id === entryId)?.sets ?? [];
  const isComplete = lastTime.some(isSteady) && sets.length >= lastTime.length;
  if (mode === "whole" || isComplete || sets.some((set) => set.doneAt === null)) return workout;
  return addSet(workout, entryId, nextPart(sets, lastTime));
}
