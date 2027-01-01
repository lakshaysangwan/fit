import type { Exercise, Routine } from "@shared/schemas";
import { newId } from "./editing";
import { activityOf } from "./parts";

export type RoutineItem = Routine["items"][number];

/** Limits of the routine schema. Going past them would stop the routine from syncing. */
export const MAX_SETS = 20;
export const MAX_ITEMS = 40;
const DEFAULT_SETS = 3;

const isDistance = ({ metric }: Exercise) => metric === "distance_duration";

/** New rows for these exercises, as far as there is room. A run is done once, anything else in a few sets. */
export function addItems(items: RoutineItem[], exerciseIds: string[], exerciseOf: (id: string) => Exercise): RoutineItem[] {
  const added = exerciseIds.map((exerciseId) => ({ id: newId(), exerciseId, sets: isDistance(exerciseOf(exerciseId)) ? 1 : DEFAULT_SETS }));
  return [...items, ...added].slice(0, MAX_ITEMS);
}

export const changeSets = (items: RoutineItem[], itemId: string, by: number): RoutineItem[] =>
  items.map((item) => (item.id === itemId ? { ...item, sets: Math.min(MAX_SETS, Math.max(1, item.sets + by)) } : item));

/** Puts a removed row back where it was, and leaves everything that changed since alone. */
export function putBack(items: RoutineItem[], item: RoutineItem, index: number): RoutineItem[] {
  return items.some(({ id }) => id === item.id) ? items : items.toSpliced(index, 0, item).slice(0, MAX_ITEMS);
}

/** Moves a row to the place of another. Goes by id, because the rows may have changed during a drag. */
export function moveTo(items: RoutineItem[], itemId: string, placeOf: string): RoutineItem[] {
  const from = items.findIndex(({ id }) => id === itemId);
  const to = items.findIndex(({ id }) => id === placeOf);
  const item = items[from];
  return item && to !== -1 ? items.toSpliced(from, 1).toSpliced(to, 0, item) : items;
}

/** What the number beside an exercise counts: sets, or for a run "run", and "parts" once it is split up. */
export function countWord(exercise: Exercise, count: number): string {
  if (!isDistance(exercise)) return count === 1 ? "set" : "sets";
  if (count > 1) return "parts";
  const activity = activityOf(exercise.name);
  return activity === "activity" ? "session" : activity;
}

/** A page of this app to go back to, or null. Anything else in the address could lead people to another site. */
export function pageInApp(path: unknown): string | null {
  return typeof path === "string" && /^\/(?![/\\])/.test(path) ? path : null;
}
