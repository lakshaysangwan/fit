import type { Routine, Workout } from "@shared/schemas";
import { formatMonth } from "./dates";
import type { Saved } from "./training";

/** The name a workout is found by: that of its routine today, so a renamed routine stays one group. */
function nameOf(workout: Workout, routines: Saved<Routine>[]): string {
  return routines.find((routine) => routine.id === workout.routineId)?.name ?? workout.name;
}

export interface NameCount {
  name: string;
  count: number;
}

/** Names worth filtering by, most used first. A name used once only would make the list longer than the history. */
export function repeatedNames(finished: Saved<Workout>[], routines: Saved<Routine>[]): NameCount[] {
  const counts = new Map<string, number>();
  for (const workout of finished) {
    const name = nameOf(workout, routines);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count })).filter(({ count }) => count > 1).toSorted((a, b) => b.count - a.count);
}

/** Null shows everything. */
export const withName = (finished: Saved<Workout>[], routines: Saved<Routine>[], name: string | null) =>
  name === null ? finished : finished.filter((workout) => nameOf(workout, routines) === name);

export interface MonthOfWorkouts {
  name: string;
  workouts: Saved<Workout>[];
}

/** Keeps the order, so newest first stays newest first. */
export function byMonth(workouts: Saved<Workout>[]): MonthOfWorkouts[] {
  const months: MonthOfWorkouts[] = [];
  for (const workout of workouts) {
    const name = formatMonth(workout.startedAt);
    if (months.at(-1)?.name === name) months.at(-1)!.workouts.push(workout);
    else months.push({ name, workouts: [workout] });
  }
  return months;
}
