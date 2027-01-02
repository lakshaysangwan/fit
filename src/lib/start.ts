import { useCallback } from "react";
import { useNavigate } from "react-router";
import type { Routine, Workout } from "@shared/schemas";
import { newId } from "./editing";
import { useStore } from "./store";
import { RUN_OUTDOORS, RUN_TREADMILL } from "./templates";
import { lastSession, planSets, type Saved } from "./training";

type PlannedExercises = { exerciseId: string; sets: number }[];

/** What a workout without a routine is called until it is finished. Then it takes the name of its first exercise. */
export const UNPLANNED_NAME = "Workout";

const RUN_NAME = "Run";

/** Whether the last run was on a treadmill, which is where the next one starts. Without any runs it starts outdoors, and the workout has a switch. */
export const runsOnTreadmill = (finished: Saved<Workout>[]) =>
  (lastSession(finished, RUN_TREADMILL)?.at ?? 0) > (lastSession(finished, RUN_OUTDOORS)?.at ?? 0);

/** What was done the last time, which is what a new workout starts from. */
export function useLastTime() {
  const { finished, exerciseOf } = useStore();
  return useCallback(
    (exerciseId: string, routineId: string | null) => {
      // An easy run and a long run are the same exercise, so the last run of this routine says more than the last run.
      const isCardio = exerciseOf(exerciseId).metric === "distance_duration";
      const sameRoutine = routineId && isCardio ? lastSession(finished.filter((w) => w.routineId === routineId), exerciseId) : null;
      return sameRoutine ?? lastSession(finished, exerciseId);
    },
    [finished, exerciseOf],
  );
}

/** Turns a list of exercises into workout entries, each filled in from the last time it was done. */
export function usePlanEntries() {
  const lastTime = useLastTime();
  return useCallback(
    (plan: PlannedExercises, routineId: string | null = null): Workout["entries"] =>
      plan.map(({ exerciseId, sets }) => ({ id: newId(), exerciseId, sets: planSets(lastTime(exerciseId, routineId)?.sets ?? [], sets) })),
    [lastTime],
  );
}

/** Starts a workout and opens it. With one already in progress it opens that one, so a double tap never makes two. */
export function useStartWorkout() {
  const { change, db, finished } = useStore();
  const planEntries = usePlanEntries();
  const navigate = useNavigate();
  const start = useCallback(
    async (name: string, plan: PlannedExercises, routineId: string | null = null) => {
      const workout: Workout = { name, startedAt: Date.now(), finishedAt: null, routineId, notes: "", entries: planEntries(plan, routineId) };
      await db.transaction("rw", db.records, async () => {
        const isBusy = (await db.live("workout")).some((w) => w.finishedAt === null);
        if (!isBusy) await change("workout", newId(), () => workout);
      });
      await navigate("/workout");
    },
    [change, db, planEntries, navigate],
  );
  const startRoutine = useCallback((routine: Saved<Routine>) => start(routine.name, routine.items, routine.id), [start]);
  const startEmpty = useCallback(() => start(UNPLANNED_NAME, []), [start]);
  const startRun = useCallback(() => start(RUN_NAME, [{ exerciseId: runsOnTreadmill(finished) ? RUN_TREADMILL : RUN_OUTDOORS, sets: 1 }]), [start, finished]);
  return { start, startRoutine, startEmpty, startRun };
}
