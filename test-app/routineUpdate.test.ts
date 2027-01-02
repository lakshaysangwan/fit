import { describe, expect, it } from "vitest";
import type { Metric, Routine, Workout, WorkoutSet } from "@shared/schemas";
import { additionsTo, withAdditions } from "@/lib/routineUpdate";
import { EMPTY_SET } from "@/lib/training";

const metricOf = (id: string): Metric => (id === "run" ? "distance_duration" : "weight_reps");
const routine: Routine = { name: "Push", sort: 0, items: [{ id: "1", exerciseId: "bench", sets: 3 }, { id: "2", exerciseId: "dip", sets: 2 }] };
const sets = (done: number, open = 0): WorkoutSet[] => [...Array.from({ length: done }, () => ({ ...EMPTY_SET, doneAt: 1 })), ...Array.from({ length: open }, () => EMPTY_SET)];
const workout = (...entries: [string, WorkoutSet[]][]): Workout => ({ name: "", startedAt: 0, finishedAt: null, routineId: "r", notes: "", entries: entries.map(([exerciseId, s], i) => ({ id: `${i}`, exerciseId, sets: s })) });

describe("offering to update the routine", () => {
  it("has nothing to offer when the routine was followed, or less was done", () => {
    expect(additionsTo(routine, workout(["bench", sets(3)], ["dip", sets(2)]), metricOf)).toEqual([]);
    expect(additionsTo(routine, workout(["bench", sets(1, 4)]), metricOf)).toEqual([]);
  });

  it("finds sets and exercises that were added and done", () => {
    const additions = additionsTo(routine, workout(["bench", sets(4)], ["dip", sets(2)], ["raise", sets(2, 1)], ["fly", sets(0, 3)]), metricOf);
    expect(additions).toEqual([{ exerciseId: "bench", sets: 4, isNew: false }, { exerciseId: "raise", sets: 2, isNew: true }]);
    expect(withAdditions(routine, additions).items).toMatchObject([{ id: "1", exerciseId: "bench", sets: 4 }, { id: "2", exerciseId: "dip", sets: 2 }, { exerciseId: "raise", sets: 2 }]);
  });

  it("takes a planned run on a treadmill for the same run", () => {
    const withRun = { ...routine, items: [{ id: "3", exerciseId: "Running_Outdoor", sets: 1 }] };
    expect(additionsTo(withRun, workout(["Running_Treadmill", sets(1)]), () => "distance_duration")).toEqual([]);
  });

  it("does not take the parts of a run for sets", () => {
    const withRun = { ...routine, items: [...routine.items, { id: "3", exerciseId: "run", sets: 1 }] };
    expect(additionsTo(withRun, workout(["run", sets(6)]), metricOf)).toEqual([]);
    expect(additionsTo(routine, workout(["run", sets(6)]), metricOf)).toEqual([{ exerciseId: "run", sets: 1, isNew: true }]);
  });
});
