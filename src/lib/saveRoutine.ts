import { useCallback } from "react";
import type { Routine, Workout } from "@shared/schemas";
import { newId } from "./editing";
import { MAX_ITEMS, MAX_SETS } from "./routines";
import { useStore } from "./store";
import type { Saved } from "./training";

export function routineOf({ name, entries }: Workout, sort: number): Routine {
  const items = entries.map(({ exerciseId, sets }) => ({ id: newId(), exerciseId, sets: Math.min(MAX_SETS, Math.max(1, sets.length)) }));
  return { name, sort, items: items.slice(0, MAX_ITEMS) };
}

/**
 * Makes a routine of a workout that has none, and ties the workout to it. The check and the change happen in one go, so
 * tapping twice never makes two.
 */
export function useSaveAsRoutine(): (workout: Saved<Workout>) => Promise<void> {
  const { db, change, routines } = useStore();
  const sort = Math.max(-1, ...routines.map((routine) => routine.sort)) + 1;
  return useCallback(
    async ({ id }) => {
      await db.transaction("rw", db.records, async () => {
        const workout = (await db.live("workout")).find((w) => w.id === id);
        const isTied = (await db.live("routine")).some((routine) => routine.id === workout?.routineId);
        if (!workout || isTied) return;
        const routineId = newId();
        await change("routine", routineId, () => routineOf(workout, sort));
        await change("workout", id, (current) => current && { ...current, routineId });
      });
    },
    [db, change, sort],
  );
}
