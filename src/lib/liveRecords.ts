import type { Metric, Workout, WorkoutEntry, WorkoutSet } from "@shared/schemas";
import { bests, effortsOf, MEASURES, MEASURES_FOR, type Measure } from "./training";

export interface Best {
  measure: Measure;
  value: number;
}

/** What to tell first. A heavier weight is the clearer news, so it comes ahead of the estimate it also raises. */
const newsOrder = (metric: Metric): readonly Measure[] => (metric === "weight_reps" ? ["weight", "oneRepMax", "plates"] : MEASURES_FOR[metric]);

/** The best of everything before this workout. */
export const bestsBefore = (earlier: Workout[], exerciseId: string, metric: Metric): Best[] => bests(effortsOf(earlier, exerciseId, metric), metric);

/** The bests in `efforts` that beat the ones from before. A first-ever best has nothing to beat, so it is not a record. */
function beaten(efforts: WorkoutSet[], before: Best[], metric: Metric): Best[] {
  const isRecord = ({ measure, value }: Best) => {
    const old = before.find((best) => best.measure === measure)?.value;
    return old !== undefined && (MEASURES[measure].lowerIsBetter ? value < old : value > old);
  };
  const order = newsOrder(metric);
  return bests(efforts, metric)
    .filter(isRecord)
    .toSorted((a, b) => order.indexOf(a.measure) - order.indexOf(b.measure));
}

/**
 * The records this workout holds so far for one exercise. The pace of a run is only known at its end: a fast first part
 * says little about the rest.
 */
export const recordsSoFar = (workout: Workout, exerciseId: string, metric: Metric, before: Best[], isRunOngoing = false): Best[] =>
  beaten(effortsOf([workout], exerciseId, metric), before, metric).filter(({ measure }) => !isRunOngoing || measure !== "pace");

/** What to announce. A kind of record that this workout already held is old news, even when it went up again. */
export const newRecord = (held: Best[], now: Best[]): Best | null => now.find(({ measure }) => !held.some((best) => best.measure === measure)) ?? null;

/** Which sets of an exercise hold a record, by index. For a run that is the part that completed it. */
export function recordSets({ exerciseId, sets }: WorkoutEntry, metric: Metric, before: Best[]): Set<number> {
  const isRun = metric === "distance_duration";
  const isOngoing = isRun && sets.some((set) => set.doneAt === null);
  const asWorkout: Workout = { name: "", startedAt: 0, finishedAt: null, routineId: null, notes: "", entries: [{ id: "", exerciseId, sets }] };
  const holder = ({ measure, value }: Best) =>
    isRun && measure !== "topSpeed" ? sets.findLastIndex((set) => set.doneAt !== null) : sets.findIndex((set) => set.doneAt !== null && MEASURES[measure].of(set) === value);
  return new Set(recordsSoFar(asWorkout, exerciseId, metric, before, isOngoing).map(holder));
}
