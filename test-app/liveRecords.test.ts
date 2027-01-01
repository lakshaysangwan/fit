import { describe, expect, it } from "vitest";
import type { Metric, Workout, WorkoutSet } from "@shared/schemas";
import { bestsBefore, newRecord, recordSets, recordsSoFar } from "@/lib/liveRecords";
import { partAt } from "@/lib/parts";
import { EMPTY_SET } from "@/lib/training";

const lift = (kg: number, reps: number, doneAt: number | null = 1): WorkoutSet => ({ ...EMPTY_SET, weightG: kg * 1_000, reps, doneAt });
const run = (km: number, minutes: number): WorkoutSet => ({ ...EMPTY_SET, distanceM: km * 1_000, durationS: minutes * 60, doneAt: 1 });
const part = (kmPerHour: number, minutes: number, doneAt: number | null = 1): WorkoutSet => ({ ...EMPTY_SET, ...partAt(kmPerHour * 1_000, minutes * 60), doneAt });
const workout = (...sets: WorkoutSet[]): Workout => ({ name: "", startedAt: 0, finishedAt: null, routineId: null, notes: "", entries: [{ id: "e", exerciseId: "x", sets }] });

/** The kinds of record announced while logging these sets one after the other. */
function announced(earlier: Workout, metric: Metric, sets: WorkoutSet[]): (string | null)[] {
  const before = bestsBefore([earlier], "x", metric);
  const held = (count: number) => recordsSoFar(workout(...sets.slice(0, count)), "x", metric, before, metric === "distance_duration" && count < sets.length);
  return sets.map((_, i) => newRecord(held(i), held(i + 1))?.measure ?? null);
}

describe("announcing records", () => {
  it("says a heavier weight once, however often it goes up in one workout", () => {
    expect(announced(workout(lift(80, 5)), "weight_reps", [lift(82.5, 5), lift(85, 5), lift(87.5, 5)])).toEqual(["weight", null, null]);
  });

  it("has nothing to say the first time an exercise is done, or for an equal result", () => {
    expect(announced(workout(), "weight_reps", [lift(80, 5)])).toEqual([null]);
    expect(announced(workout(lift(80, 5)), "weight_reps", [lift(80, 5)])).toEqual([null]);
  });

  it("judges a run by all its parts, and its pace only when it is over", () => {
    const parts = [part(14, 5), part(6, 5), part(12, 10)];
    expect(announced(workout(run(2, 12)), "distance_duration", parts)).toEqual([null, null, "distance"]);
    const over = recordsSoFar(workout(...parts), "x", "distance_duration", bestsBefore([workout(run(2, 12))], "x", "distance_duration"));
    expect(over.map(({ measure }) => measure)).toContain("pace");
  });
});

describe("the sets that hold a record", () => {
  const before = bestsBefore([workout(lift(80, 5))], "x", "weight_reps");
  const held = (...sets: WorkoutSet[]) => [...recordSets(workout(...sets).entries[0]!, "weight_reps", before)];

  it("are the best ones, not every one that beat last time", () => expect(held(lift(82.5, 5), lift(85, 5), lift(80, 5))).toEqual([1]));
  it("do not include planned sets", () => expect(held(lift(80, 5), lift(90, 5, null))).toEqual([]));
});
