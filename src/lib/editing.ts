import type { Workout, WorkoutEntry, WorkoutSet } from "@shared/schemas";
import { planSets } from "./training";

/** Points at one set of a workout. */
export interface Target {
  entryId: string;
  index: number;
}

export const newId = () => crypto.randomUUID();

/** The server's limits. Anything beyond them would be refused, and the whole workout with it. */
const MAX_SETS = 50;
const MAX_ENTRIES = 40;

export const mapEntry = (workout: Workout, entryId: string, change: (entry: WorkoutEntry) => WorkoutEntry): Workout => ({
  ...workout,
  entries: workout.entries.map((entry) => (entry.id === entryId ? change(entry) : entry)),
});

/** Whether nothing was filled in yet. */
export const isBlank = (set: WorkoutSet) => [set.weightG, set.plates, set.reps, set.durationS, set.distanceM].every((v) => v === null);

const insertAt = <T>(items: T[], index: number, item: T): T[] => items.toSpliced(Math.min(index, items.length), 0, item);

/**
 * What a later planned set becomes once an earlier one was logged. A changed weight carries on to the sets planned at
 * the old weight, and empty sets take the numbers just used, so nobody types the same thing three times. Weight and
 * plate count move as a pair, so switching from one to the other never leaves a set with both.
 */
function follow(planned: WorkoutSet, before: WorkoutSet, logged: WorkoutSet): WorkoutSet {
  if (isBlank(planned)) return planSets([logged], 1)[0]!;
  const isSameLoad = planned.weightG === before.weightG && planned.plates === before.plates;
  return isSameLoad ? { ...planned, weightG: logged.weightG, plates: logged.plates } : planned;
}

/**
 * Saves the numbers for a set and marks it done. Changing a set that was already done keeps its original time. Training
 * an exercise that was skipped brings it back.
 */
export function logSet(workout: Workout, { entryId, index }: Target, values: WorkoutSet, now = Date.now()): Workout {
  return mapEntry(workout, entryId, ({ skipped: _skipped, ...entry }) => {
    const before = entry.sets[index];
    if (!before) return entry;
    const logged = { ...values, doneAt: before.doneAt ?? now };
    const sets = entry.sets.map((set, i) => {
      if (i === index) return logged;
      return i > index && set.doneAt === null && before.doneAt === null ? follow(set, before, logged) : set;
    });
    return { ...entry, sets };
  });
}

/** Takes back a set that was logged by mistake. Its numbers stay filled in. */
export function unlogSet(workout: Workout, { entryId, index }: Target): Workout {
  return mapEntry(workout, entryId, (entry) => ({ ...entry, sets: entry.sets.map((set, i) => (i === index ? { ...set, doneAt: null } : set)) }));
}

/** Leaves an exercise out for today, or takes that back. */
export function skipEntry(workout: Workout, entryId: string, isSkipped: boolean): Workout {
  return mapEntry(workout, entryId, ({ skipped: _skipped, ...entry }) => (isSkipped ? { ...entry, skipped: true } : entry));
}

/** One more set, filled in like the one before it unless other numbers are given. */
export function addSet(workout: Workout, entryId: string, like?: WorkoutSet): Workout {
  return mapEntry(workout, entryId, (entry) => {
    if (entry.sets.length >= MAX_SETS) return entry;
    return { ...entry, sets: [...entry.sets, ...planSets(like ? [like] : entry.sets.slice(-1), 1)] };
  });
}

export const addEntries = (workout: Workout, added: WorkoutEntry[]): Workout => ({ ...workout, entries: [...workout.entries, ...added].slice(0, MAX_ENTRIES) });

/**
 * Puts the exercises of a routine in. With nothing in the workout yet it becomes a workout of that routine, so the week
 * ticks it off. Otherwise it stays what it is, and exercises that are there already are not added again.
 */
export function addRoutine(workout: Workout, { id, name }: { id: string; name: string }, entries: WorkoutEntry[]): Workout {
  if (!workout.entries.length) return { ...workout, routineId: id, name, entries: entries.slice(0, MAX_ENTRIES) };
  const present = new Set(workout.entries.map((entry) => entry.exerciseId));
  return addEntries(workout, entries.filter((entry) => !present.has(entry.exerciseId)));
}

/** Everything needed to put back something that was removed. */
export interface Removed {
  entry: WorkoutEntry;
  entryIndex: number;
  /** The set that was removed, when it was not the whole exercise. */
  setIndex: number | null;
}

/** Call it before removing, and keep the result for Undo. */
export function whatIsAt(workout: Workout, entryId: string, setIndex: number | null = null): Removed | null {
  const entryIndex = workout.entries.findIndex((entry) => entry.id === entryId);
  const entry = workout.entries[entryIndex];
  return entry ? { entry, entryIndex, setIndex } : null;
}

/** Puts back only what was removed, at its old place, and leaves everything that was done in the meantime alone. */
export function restore(workout: Workout, { entry, entryIndex, setIndex }: Removed): Workout {
  const isStillThere = workout.entries.some((current) => current.id === entry.id);
  if (!isStillThere) {
    const sets = setIndex === null ? entry.sets : entry.sets.slice(setIndex, setIndex + 1);
    return { ...workout, entries: insertAt(workout.entries, entryIndex, { ...entry, sets }) };
  }
  const set = setIndex === null ? undefined : entry.sets[setIndex];
  return set ? mapEntry(workout, entry.id, (current) => ({ ...current, sets: insertAt(current.sets, setIndex!, set) })) : workout;
}

/** Removes a set, and the exercise with it when that was its only one. */
export function removeSet(workout: Workout, { entryId, index }: Target): Workout {
  const changed = mapEntry(workout, entryId, (entry) => ({ ...entry, sets: entry.sets.filter((_, i) => i !== index) }));
  return { ...changed, entries: changed.entries.filter((entry) => entry.sets.length > 0) };
}

export const removeEntry = (workout: Workout, entryId: string): Workout => ({ ...workout, entries: workout.entries.filter((entry) => entry.id !== entryId) });

/** Drops the sets that are still planned. What was done stays. */
export const dropPlanned = (workout: Workout, entryId: string): Workout =>
  mapEntry(workout, entryId, (entry) => ({ ...entry, sets: entry.sets.filter((set) => set.doneAt !== null) }));

/**
 * Does another exercise instead, for example when a machine is taken. Sets that were already done stay with the exercise
 * they were done with, and the new one takes over the rest.
 */
export function replaceEntry(workout: Workout, entryId: string, replacement: WorkoutEntry): Workout {
  const swap = (entry: WorkoutEntry) => {
    const done = entry.sets.filter((set) => set.doneAt !== null);
    return done.length ? [{ ...entry, sets: done }, replacement] : [replacement];
  };
  return { ...workout, entries: workout.entries.flatMap((entry) => (entry.id === entryId ? swap(entry) : [entry])).slice(0, MAX_ENTRIES) };
}

/** Moves the item at `index` up (-1) or down (1). */
export function moveItem<T>(items: T[], index: number, by: -1 | 1): T[] {
  const item = items[index];
  const other = items[index + by];
  if (item === undefined || other === undefined) return items;
  return items.map((current, i) => (i === index ? other : i === index + by ? item : current));
}

/** The set to do next: the rest of this exercise, then the exercises after it, then any passed over earlier. Never one that was skipped for today. */
export function nextTarget(workout: Workout, from: Target | null): Target | null {
  const open = workout.entries.flatMap((entry, entryIndex) =>
    entry.skipped ? [] : entry.sets.flatMap((set, index) => (set.doneAt === null ? [{ entryId: entry.id, entryIndex, index }] : [])),
  );
  const currentEntry = workout.entries.findIndex((entry) => entry.id === from?.entryId);
  const next =
    open.find((t) => t.entryIndex === currentEntry && t.index > (from?.index ?? -1)) ??
    open.find((t) => t.entryIndex === currentEntry) ??
    open.find((t) => t.entryIndex > currentEntry) ??
    open[0];
  return next ? { entryId: next.entryId, index: next.index } : null;
}

export const isSameTarget = (a: Target | null, b: Target | null) => a?.entryId === b?.entryId && a?.index === b?.index;

export const setAt = (workout: Workout, target: Target | null): WorkoutSet | undefined =>
  target ? workout.entries.find((entry) => entry.id === target.entryId)?.sets[target.index] : undefined;

/** The set logged most recently, which is where someone left off. */
export function lastLogged(workout: Workout): Target | null {
  const done = workout.entries.flatMap(({ id: entryId, sets }) => sets.map(({ doneAt }, index) => ({ entryId, index, doneAt: doneAt ?? 0 })));
  const last = done.reduce((latest, set) => (set.doneAt > latest.doneAt ? set : latest), { entryId: "", index: 0, doneAt: 0 });
  return last.doneAt ? { entryId: last.entryId, index: last.index } : null;
}

export const moveEntry = (workout: Workout, entryId: string, by: -1 | 1): Workout => ({
  ...workout,
  entries: moveItem(workout.entries, workout.entries.findIndex((entry) => entry.id === entryId), by),
});

/** The same set after others before it were removed (-1) or put back (1) at `from`. */
export const shiftTarget = (target: Target | null, from: Target, by: -1 | 1): Target | null =>
  target?.entryId === from.entryId && target.index > from.index ? { ...target, index: target.index + by } : target;
