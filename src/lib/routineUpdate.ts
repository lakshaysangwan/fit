import type { Metric, Routine, Workout } from "@shared/schemas";
import { newId } from "./editing";
import { isPlainRun } from "./templates";

/** More of an exercise than the routine plans, or one that is not in it. */
export interface Addition {
  exerciseId: string;
  /** How many sets there are now. */
  sets: number;
  isNew: boolean;
}

const MAX_ITEM_SETS = 20;
const MAX_ITEMS = 40;

const sumSets = (items: { exerciseId: string; sets: number }[], exerciseId: string) => items.filter((item) => item.exerciseId === exerciseId).reduce((sum, item) => sum + item.sets, 0);

/**
 * What was done beyond the routine. Things left out do not count: a short day should not shrink the routine. The parts
 * of a run are not sets, so only a new run counts.
 */
export function additionsTo(routine: Routine, workout: Workout, metricOf: (exerciseId: string) => Metric): Addition[] {
  const isRun = (exerciseId: string) => metricOf(exerciseId) === "distance_duration";
  const done = workout.entries.map(({ exerciseId, sets }) => ({ exerciseId, sets: sets.filter((set) => set.doneAt !== null).length })).filter(({ sets }) => sets > 0);
  return [...new Set(done.map(({ exerciseId }) => exerciseId))].flatMap((exerciseId) => {
    // The same run in another place is what the routine asked for.
    if (isPlainRun(exerciseId) && routine.items.some((item) => isPlainRun(item.exerciseId))) return [];
    const planned = sumSets(routine.items, exerciseId);
    const sets = isRun(exerciseId) ? 1 : sumSets(done, exerciseId);
    return sets > planned ? [{ exerciseId, sets: Math.min(sets, MAX_ITEM_SETS), isNew: planned === 0 }] : [];
  });
}

export function withAdditions(routine: Routine, additions: Addition[]): Routine {
  const items = [...routine.items];
  for (const { exerciseId, sets, isNew } of additions) {
    if (isNew) items.push({ id: newId(), exerciseId, sets });
    else {
      const last = items.findLastIndex((item) => item.exerciseId === exerciseId);
      const item = items[last];
      if (item) items[last] = { ...item, sets: Math.min(item.sets + sets - sumSets(items, exerciseId), MAX_ITEM_SETS) };
    }
  }
  return { ...routine, items: items.slice(0, MAX_ITEMS) };
}
