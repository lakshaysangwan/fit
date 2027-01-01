import { describe, expect, it } from "vitest";
import {
  bests,
  brokenRecord,
  distanceAt,
  effortsOf,
  EMPTY_SET,
  finishWorkout,
  formatMeasure,
  formatSet,
  isLoggable,
  lastSession,
  nextRoutine,
  oneRepMax,
  planSets,
  startOfWeek,
  trainedExercises,
  trend,
  weekSummary,
  type Saved,
} from "@/lib/training";
import { formatDuration, formatMinutes, fromGrams, fromMetres, toGrams, toMetres, unitsForLocale } from "@/lib/units";
import type { Routine, Workout, WorkoutSet } from "@shared/schemas";

const METRIC = { weightUnit: "kg", distanceUnit: "km" } as const;
const US = { weightUnit: "lb", distanceUnit: "mi" } as const;
const lift = (kg: number, reps: number, doneAt: number | null = 1): WorkoutSet => ({ ...EMPTY_SET, weightG: kg * 1_000, reps, doneAt });
const byPlates = (plates: number, reps: number, doneAt: number | null = 1): WorkoutSet => ({ ...EMPTY_SET, plates, reps, doneAt });
const run = (km: number, minutes: number): WorkoutSet => ({ ...EMPTY_SET, distanceM: km * 1_000, durationS: minutes * 60, doneAt: 1 });
/** Part of a run at one speed. */
const part = (kmPerHour: number, minutes: number): WorkoutSet => ({
  ...EMPTY_SET,
  topSpeedMPerH: kmPerHour * 1_000,
  durationS: minutes * 60,
  distanceM: distanceAt(kmPerHour * 1_000, minutes * 60),
  doneAt: 1,
});
const workout = (id: string, startedAt: number, exerciseId: string, sets: WorkoutSet[], routineId: string | null = null): Saved<Workout> => ({
  id,
  name: id,
  startedAt,
  finishedAt: startedAt + 60_000,
  routineId,
  notes: "",
  entries: [{ id: `${id}-e`, exerciseId, sets }],
});
const routine = (id: string, sort: number): Saved<Routine> => ({ id, name: id, sort, items: [{ id: "i", exerciseId: "squat", sets: 3 }] });

describe("units", () => {
  it("gives back the same number after storing it, in every unit", () => {
    for (let value = 0; value <= 500; value += 0.5) {
      expect(fromGrams(toGrams(value, "lb"), "lb")).toBe(value);
      expect(fromGrams(toGrams(value, "kg"), "kg")).toBe(value);
    }
    for (const value of [0.4, 3.1, 5, 13.11, 26.22]) expect(fromMetres(toMetres(value, "mi"), "mi")).toBe(value);
  });

  it.each([
    [0, "0:00"],
    [95, "1:35"],
    [3_725, "1:02:05"],
  ])("shows %i seconds as %s", (seconds, text) => expect(formatDuration(seconds)).toBe(text));

  it.each([
    [20_000, "1 min"],
    [45 * 60_000, "45 min"],
    [60 * 60_000, "1 h"],
    [65 * 60_000, "1 h 5 min"],
  ])("shows %i ms as %s", (ms, text) => expect(formatMinutes(ms)).toBe(text));

  it("starts in the units people use where they live", () => {
    expect(unitsForLocale("en-US")).toEqual(US);
    expect(unitsForLocale("en-IN")).toEqual(METRIC);
  });
});

describe("sets", () => {
  it("writes a set the way people say it", () => {
    expect(formatSet(lift(62.5, 8), "weight_reps", METRIC)).toBe("62.5 kg × 8");
    expect(formatSet(byPlates(7, 10), "weight_reps", METRIC)).toBe("7 plates × 10");
    expect(formatSet(byPlates(1, 10), "weight_reps", US)).toBe("1 plate × 10");
    expect(formatSet(EMPTY_SET, "weight_reps", METRIC)).toBe("– × –");
    expect(formatSet({ ...EMPTY_SET, reps: 12 }, "reps", METRIC)).toBe("12 reps");
    expect(formatSet({ ...EMPTY_SET, durationS: 90 }, "duration", METRIC)).toBe("1:30");
    expect(formatSet(run(5, 27.5), "distance_duration", METRIC)).toBe("5 km in 27:30");
    expect(formatSet(EMPTY_SET, "distance_duration", METRIC)).toBe("–");
    expect(formatSet({ ...EMPTY_SET, weightG: 10_000, reps: 6 }, "reps", METRIC)).toBe("+10 kg × 6");
    expect(formatSet({ ...run(5, 30), topSpeedMPerH: 14_000 }, "distance_duration", METRIC)).toBe("5 km in 30:00, top 14 km/h");
    expect(formatSet(part(12, 2), "distance_duration", METRIC)).toBe("0.4 km in 2:00, at 12 km/h");
  });

  it("offers a steady speed again, but not the top speed of a whole run", () => {
    expect(planSets([part(12, 2)], 1)).toEqual([{ ...part(12, 2), doneAt: null }]);
    expect(planSets([{ ...run(5, 30), topSpeedMPerH: 14_000 }], 1)).toEqual([{ ...run(5, 30), doneAt: null }]);
  });

  it("can only be logged once its numbers are in", () => {
    expect(isLoggable(EMPTY_SET, "weight_reps")).toBe(false);
    expect(isLoggable({ ...EMPTY_SET, weightG: 50_000 }, "weight_reps")).toBe(false);
    expect(isLoggable({ ...EMPTY_SET, weightG: 0, reps: 5 }, "weight_reps")).toBe(true);
    expect(isLoggable(byPlates(1, 5), "weight_reps")).toBe(true);
    expect(isLoggable(byPlates(0, 5), "weight_reps")).toBe(false);
    expect(isLoggable({ ...EMPTY_SET, plates: 7 }, "weight_reps")).toBe(false);
    expect(isLoggable({ ...EMPTY_SET, reps: 0 }, "reps")).toBe(false);
    expect(isLoggable({ ...EMPTY_SET, distanceM: 400 }, "distance_duration")).toBe(true);
  });

  it("fills planned sets from last time, repeating the last one if more are planned", () => {
    expect(planSets([lift(60, 8), lift(55, 10)], 3)).toEqual([lift(60, 8, null), lift(55, 10, null), lift(55, 10, null)]);
    expect(planSets([], 2)).toEqual([EMPTY_SET, EMPTY_SET]);
  });
});

describe("workouts", () => {
  const history = [workout("new", 2_000, "squat", [lift(70, 5)]), workout("old", 1_000, "squat", [lift(60, 5)])];

  it("finds the last time an exercise was done", () => {
    expect(lastSession(history, "squat")).toEqual({ at: 2_000, sets: [lift(70, 5)] });
    expect(lastSession(history, "bench")).toBeNull();
  });

  it("drops planned sets that were never done, and saves nothing for an empty workout", () => {
    const active = { ...workout("w", 1, "squat", [lift(60, 5), lift(60, 5, null)]), finishedAt: null };
    expect(finishWorkout(active, 99)).toMatchObject({ finishedAt: 99, entries: [{ sets: [lift(60, 5)] }] });
    expect(finishWorkout({ ...active, entries: [{ id: "e", exerciseId: "squat", sets: [EMPTY_SET] }] }, 99)).toBeNull();
  });

  it("forgets which exercises were skipped", () => {
    const active = { ...workout("w", 1, "squat", [lift(60, 5)]), finishedAt: null };
    expect(finishWorkout({ ...active, entries: [{ ...active.entries[0]!, skipped: true }] }, 99)?.entries[0]).not.toHaveProperty("skipped");
  });

  it("starts a run that was written down afterwards early enough to fit its time", () => {
    const openedAt = 100 * 60_000;
    const now = openedAt + 60_000;
    const active = { ...workout("w", openedAt, "run", [run(7, 40)]), finishedAt: null };
    expect(finishWorkout(active, now)).toMatchObject({ startedAt: now - 40 * 60_000, finishedAt: now });
    expect(finishWorkout({ ...active, finishedAt: now }, now)?.startedAt).toBe(openedAt);
  });

  it("rotates routines", () => {
    const routines = [routine("push", 0), routine("pull", 1), routine("legs", 2)];
    const done = (...ids: string[]) => ids.map((id, i) => workout(id, 1_000 - i, "squat", [lift(1, 1)], id));
    expect(nextRoutine(routines, [])?.routine.id).toBe("push");
    expect(nextRoutine(routines, done("push"))?.routine.id).toBe("pull");
    expect(nextRoutine(routines, done("pull", "push"))?.routine.id).toBe("legs");
    expect(nextRoutine(routines, done("legs", "pull", "push"))?.routine.id).toBe("push");
    expect(nextRoutine([], [])).toBeNull();
  });

  it("counts the week from Monday, Sunday included", () => {
    const sunday = new Date(2027, 0, 10, 20).getTime();
    expect(startOfWeek(sunday)).toEqual(new Date(2027, 0, 4));
    const monday = new Date(2027, 0, 4, 0, 30).getTime();
    const before = new Date(2027, 0, 3, 23, 30).getTime();
    const summary = weekSummary([workout("a", sunday, "x", []), workout("b", monday, "x", []), workout("c", before, "x", [])], sunday);
    expect(summary).toEqual({ days: [true, false, false, false, false, false, true], workouts: 2, activeMs: 120_000 });
  });

  it("lists trained exercises, latest first", () => {
    expect(trainedExercises([...history, workout("older", 500, "run", [run(5, 30)])])).toEqual([
      { exerciseId: "squat", lastAt: 2_000, sessions: 2 },
      { exerciseId: "run", lastAt: 500, sessions: 1 },
    ]);
  });
});

describe("progress", () => {
  it("estimates a one-rep max only where the formula holds", () => {
    expect(oneRepMax(lift(100, 1))).toBe(100_000);
    expect(oneRepMax(lift(90, 10))).toBe(120_000);
    expect(oneRepMax(lift(40, 13))).toBeNull();
    expect(oneRepMax(lift(0, 5))).toBeNull();
  });

  it("finds records, where a faster pace is a lower number", () => {
    const runs = [run(5, 30), run(10, 70), run(0.4, 1)];
    expect(bests(runs, "distance_duration")).toEqual([
      { measure: "distance", value: 10_000 },
      { measure: "pace", value: 360 },
      { measure: "duration", value: 4_200 },
    ]);
    expect(formatMeasure(360, "pace", METRIC)).toBe("6:00 /km");
    expect(formatMeasure(360, "pace", US)).toBe("9:39 /mi");
  });

  it("announces only real records", () => {
    const earlier = [lift(60, 8)];
    expect(brokenRecord(lift(62.5, 5), earlier, "weight_reps")).toBe("weight");
    expect(brokenRecord(lift(60, 9), earlier, "weight_reps")).toBe("oneRepMax");
    expect(brokenRecord(lift(60, 8), earlier, "weight_reps")).toBeNull();
    expect(brokenRecord(lift(60, 8), [], "weight_reps")).toBeNull();
    expect(brokenRecord(run(5, 25), [run(5, 30)], "distance_duration")).toBe("pace");
  });

  it("keeps plate counts and weights apart", () => {
    const mixed = [lift(60, 8), byPlates(7, 10)];
    expect(bests(mixed, "weight_reps")).toEqual([
      { measure: "oneRepMax", value: 76_000 },
      { measure: "weight", value: 60_000 },
      { measure: "plates", value: 7 },
    ]);
    expect(bests([byPlates(7, 10)], "weight_reps")).toEqual([{ measure: "plates", value: 7 }]);
    expect(formatMeasure(7, "plates", METRIC)).toBe("7 plates");
    expect(brokenRecord(byPlates(8, 5), mixed, "weight_reps")).toBe("plates");
    expect(brokenRecord(byPlates(7, 12), mixed, "weight_reps")).toBeNull();
    expect(brokenRecord(byPlates(8, 5), [lift(60, 8)], "weight_reps")).toBeNull();
    expect(brokenRecord(lift(62.5, 5), [byPlates(7, 10)], "weight_reps")).toBeNull();
  });

  it("plots one point per workout, oldest first", () => {
    const finished = [workout("b", 2, "squat", [lift(50, 1), lift(70, 1)]), workout("x", 1.5, "bench", [lift(99, 1)]), workout("a", 1, "squat", [lift(60, 1)])];
    expect(trend(finished, "squat", "weight_reps", "weight")).toEqual([
      { at: 1, value: 60_000 },
      { at: 2, value: 70_000 },
    ]);
  });

  it("counts a run done in parts as one run", () => {
    const intervals = [workout("a", 1, "run", [part(8, 5), part(12, 2), part(6, 3)])];
    const [effort, ...others] = effortsOf(intervals, "run", "distance_duration");
    expect(others).toEqual([]);
    expect(effort).toMatchObject({ distanceM: 667 + 400 + 300, durationS: 600, topSpeedMPerH: 12_000 });
    expect(bests([effort!], "distance_duration").map((b) => b.measure)).toEqual(["distance", "pace", "topSpeed", "duration"]);
    expect(formatMeasure(12_000, "topSpeed", METRIC)).toBe("12 km/h");
    expect(formatMeasure(toMetres(7.5, "mi"), "topSpeed", US)).toBe("7.5 mph");
  });

  it("never adds up parts that miss a distance or a time, which would fake a fast pace", () => {
    const noTime = { ...EMPTY_SET, distanceM: 5_000, doneAt: 1 };
    expect(effortsOf([workout("a", 1, "run", [noTime, run(1, 6)])], "run", "distance_duration")).toEqual([noTime, run(1, 6)]);
  });

  it("does not call an average speed a top speed", () => {
    expect(bests([run(5, 25)], "distance_duration").map((b) => b.measure)).toEqual(["distance", "pace", "duration"]);
  });

  it("keeps added weight and reps as separate records", () => {
    const pullUps = (reps: number, kg: number | null): WorkoutSet => ({ ...EMPTY_SET, reps, weightG: kg === null ? null : kg * 1_000, doneAt: 1 });
    expect(brokenRecord(pullUps(5, 12.5), [pullUps(10, null), pullUps(5, 10)], "reps")).toBe("addedWeight");
    expect(brokenRecord(pullUps(11, null), [pullUps(10, null), pullUps(5, 10)], "reps")).toBe("reps");
  });

  it("rounds estimates, which are never exact", () => {
    expect(formatMeasure(91_830, "oneRepMax", METRIC)).toBe("92 kg");
  });
});
