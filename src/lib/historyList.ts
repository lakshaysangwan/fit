import type { Exercise, Routine, Workout } from "@shared/schemas";
import { formatMonth } from "./dates";
import { searchExercises } from "./search";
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

export interface FoundWorkouts {
  workouts: Saved<Workout>[];
  /** By workout id, the exercises it was found by. Only for those whose own name or month does not match. */
  through: Map<string, string[]>;
}

/** Finds workouts by name, by month or by what was done in them, with the same rules as the search for an exercise. */
export function searchWorkouts(finished: Saved<Workout>[], routines: Saved<Routine>[], exerciseOf: (id: string) => Exercise, query: string): FoundWorkouts {
  const through = new Map<string, string[]>();
  if (!query.trim()) return { workouts: finished, through };
  // Two years of workouts hold a few dozen different exercises and names, so each of those is looked at once.
  const exerciseIds = new Set(finished.flatMap(({ entries }) => entries.map(({ exerciseId }) => exerciseId)));
  const exercises = new Map(searchExercises([...exerciseIds].map((id) => ({ id, ...exerciseOf(id) })), query).map(({ id, name }) => [id, name]));
  const wordsOf = (workout: Saved<Workout>) => [nameOf(workout, routines), workout.name, formatMonth(workout.startedAt)];
  const texts = [...new Set(finished.flatMap(wordsOf))];
  const matching = new Set(searchExercises(texts.map((name) => ({ id: name, name, metric: "reps" as const, muscle: "", equipment: "" })), query).map(({ id }) => id));
  const workouts = finished.filter((workout) => {
    if (wordsOf(workout).some((text) => matching.has(text))) return true;
    const names = [...new Set(workout.entries.flatMap(({ exerciseId }) => exercises.get(exerciseId) ?? []))];
    if (names.length) through.set(workout.id, names);
    return names.length > 0;
  });
  return { workouts, through };
}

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
