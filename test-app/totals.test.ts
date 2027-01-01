import { describe, expect, it } from "vitest";
import library from "@/data/exercise-library.json";
import { bestsOf, byExercise, changeFrom, isRun, outingOf, perRange, recordsByWorkout, RUNNING, sessionsFrom, totalsOf, within, type Session } from "@/lib/totals";
import { distanceAt, EMPTY_SET, newestFirst, type Saved } from "@/lib/training";
import type { Exercise, Metric, Workout, WorkoutSet } from "@shared/schemas";

const SQUAT = "Barbell_Squat";
const OUTDOOR = "Running_Outdoor";
const TREADMILL = "Running_Treadmill";
const METRICS: Record<string, Metric> = { [OUTDOOR]: "distance_duration", [TREADMILL]: "distance_duration", PullUp: "reps", Plank: "duration" };
const exerciseOf = (id: string): Exercise => ({ name: id, metric: METRICS[id] ?? "weight_reps", muscle: "", equipment: "" });

const done = (set: Partial<WorkoutSet>): WorkoutSet => ({ ...EMPTY_SET, doneAt: 1, ...set });
const lift = (kg: number, reps: number) => done({ weightG: kg * 1_000, reps });
const byPlates = (plates: number, reps: number) => done({ plates, reps });
const run = (km: number, minutes: number, topKmPerHour?: number) =>
  done({ distanceM: km * 1_000, durationS: minutes * 60, topSpeedMPerH: topKmPerHour === undefined ? null : topKmPerHour * 1_000 });
const part = (kmPerHour: number, minutes: number) =>
  done({ topSpeedMPerH: kmPerHour * 1_000, durationS: minutes * 60, distanceM: distanceAt(kmPerHour * 1_000, minutes * 60) });

const day = (date: number, hour = 18) => new Date(2026, 11, date, hour).getTime();
const LASTS_MS = 45 * 60_000;
type Done = [exerciseId: string, sets: WorkoutSet[]];
const workout = (id: string, startedAt: number, ...entries: Done[]): Saved<Workout> => ({
  id,
  name: id,
  startedAt,
  finishedAt: startedAt + LASTS_MS,
  routineId: null,
  notes: "",
  entries: entries.map(([exerciseId, sets], i) => ({ id: `${id}-${i}`, exerciseId, sets })),
});
const sessionsOf = (...workouts: Saved<Workout>[]): Session[] => sessionsFrom(workouts.toSorted(newestFirst), exerciseOf);

describe("what counts as running", () => {
  const byId = new Map((library as Saved<Exercise>[]).map((e) => [e.id, e]));

  it("only names exercises that exist and have a distance", () => {
    for (const id of [...RUNNING.outdoor, ...RUNNING.treadmill]) expect(byId.get(id)?.metric, id).toBe("distance_duration");
  });

  it("covers every running, jogging and sprinting entry of the library that has a distance", () => {
    const running = [...byId.values()].filter((e) => e.metric === "distance_duration" && /\brun|jog|sprint/i.test(e.name));
    // Jogging in water and pushing a sled are measured in distance too, but nobody would add them to their runs.
    const notRuns = ["Aqua_Jogging", "Prowler_Sprint"];
    expect(running.map((e) => e.id).filter((id) => !notRuns.includes(id) && !isRun({ exerciseId: id }))).toEqual([]);
  });

  it("has a word for one go at running, walking and cycling", () => {
    expect([OUTDOOR, "Walking_Treadmill", "Bicycling", "Rowing_Stationary", SQUAT].map(outingOf)).toEqual(["run", "walk", "ride", null, null]);
  });
});

describe("totals", () => {
  it("counts a run in several parts as one run, with the distance and time of all parts", () => {
    const totals = totalsOf(sessionsOf(workout("a", day(3), [TREADMILL, [part(8, 5), part(12, 2), part(6, 3)]])));
    expect(totals).toMatchObject({ workouts: 1, outings: 1, sets: 3, distanceM: 667 + 400 + 300, durationS: 600 });
    expect(totals.pace).toBeCloseTo(600 / 1.367);
  });

  it("counts two separate runs in one workout as two runs", () => {
    const totals = totalsOf(sessionsOf(workout("a", day(3), [OUTDOOR, [run(5, 30)]], [TREADMILL, [run(2, 10)]], [OUTDOOR, [run(1, 6)]])));
    expect(totals).toMatchObject({ workouts: 1, outings: 3, distanceM: 8_000 });
  });

  it("weighs the average pace by distance, and leaves out runs without a distance or a time", () => {
    const noTime = done({ distanceM: 50_000 });
    const noDistance = done({ durationS: 9_000 });
    const totals = totalsOf(sessionsOf(workout("a", day(1), [OUTDOOR, [run(10, 50)]]), workout("b", day(2), [OUTDOOR, [run(2, 14)]]), workout("c", day(3), [OUTDOOR, [noTime]]), workout("d", day(4), [OUTDOOR, [noDistance]])));
    expect(totals.pace).toBe((64 * 60) / 12);
    expect(totals).toMatchObject({ outings: 4, distanceM: 62_000 });
  });

  it("has no average pace when no run has both", () => {
    expect(totalsOf(sessionsOf(workout("a", day(1), [OUTDOOR, [done({ distanceM: 5_000 })]]))).pace).toBeNull();
    expect(totalsOf([]).pace).toBeNull();
  });

  it("adds up weight × reps, and says how many sets were logged in plates", () => {
    const totals = totalsOf(sessionsOf(workout("a", day(1), [SQUAT, [lift(100, 5), lift(80, 10), byPlates(7, 10), byPlates(8, 8)]])));
    expect(totals).toMatchObject({ liftedG: 1_300_000, setsInPlates: 2, sets: 4, reps: 33 });
  });

  it("does not count the weight added to a pull-up as the weight lifted", () => {
    const totals = totalsOf(sessionsOf(workout("a", day(1), ["PullUp", [done({ weightG: 10_000, reps: 6 }), done({ reps: 10 })]])));
    expect(totals).toMatchObject({ liftedG: 0, setsInPlates: 0, reps: 16, sets: 2 });
  });

  it("counts each workout's time once, however many exercises it had", () => {
    const totals = totalsOf(sessionsOf(workout("a", day(1), [SQUAT, [lift(1, 1)]], ["PullUp", [done({ reps: 1 })]], ["Plank", [done({ durationS: 90 })]])));
    expect(totals).toMatchObject({ workouts: 1, trainedS: LASTS_MS / 1_000, durationS: 90 });
  });

  it("ignores sets that were planned but never done", () => {
    const planned = { ...lift(100, 5), doneAt: null };
    expect(sessionsOf(workout("a", day(1), [SQUAT, [planned]]))).toEqual([]);
    expect(totalsOf(sessionsOf(workout("a", day(1), [SQUAT, [planned, lift(60, 5)]])))).toMatchObject({ sets: 1, liftedG: 300_000 });
  });
});

describe("periods", () => {
  const range = { from: day(7, 0), to: day(14, 0) };

  it("takes the first moment of a period and leaves out the first of the next", () => {
    const sessions = sessionsOf(workout("before", range.from - 1, [SQUAT, [lift(1, 1)]]), workout("first", range.from, [SQUAT, [lift(1, 1)]]), workout("next", range.to, [SQUAT, [lift(1, 1)]]));
    expect(within(sessions, range).map((s) => s.workout.id)).toEqual(["first"]);
  });

  it("gives each bar its own total, and zero where nothing happened", () => {
    const sessions = sessionsOf(workout("a", day(7), [OUTDOOR, [run(5, 30)]]), workout("b", day(7, 6), [TREADMILL, [run(3, 20)]]), workout("c", day(9), [OUTDOOR, [run(4, 25)]]));
    const days = [7, 8, 9].map((date) => ({ from: day(date, 0), to: day(date + 1, 0) }));
    expect(perRange(sessions, days, (t) => t.distanceM)).toEqual([8_000, 0, 4_000]);
  });

  it("only compares when there is something on both sides", () => {
    expect(changeFrom(5_000, 8_000)).toBe(3_000);
    expect(changeFrom(8_000, 8_000)).toBe(0);
    expect(changeFrom(0, 8_000)).toBeNull();
    expect(changeFrom(undefined, 8_000)).toBeNull();
    expect(changeFrom(null, 300)).toBeNull();
  });
});

describe("bests", () => {
  it("takes a top speed only from runs where one was entered", () => {
    const withoutOne = sessionsOf(workout("a", day(1), [OUTDOOR, [run(5, 25)]]));
    expect(bestsOf(withoutOne)).toEqual({ distance: 5_000, pace: 300, duration: 1_500 });
    const withOne = sessionsOf(workout("a", day(1), [OUTDOOR, [run(5, 25)]]), workout("b", day(2), [TREADMILL, [run(3, 21, 13.5)]]));
    expect(bestsOf(withOne)).toMatchObject({ topSpeed: 13_500, distance: 5_000, pace: 300 });
  });

  it("is empty without sessions", () => expect(bestsOf([])).toEqual({}));

  it("keeps exercises apart, in the order they were last done", () => {
    const sessions = sessionsOf(workout("old", day(1), [SQUAT, [lift(60, 5)]], [OUTDOOR, [run(5, 30)]]), workout("new", day(5), [OUTDOOR, [run(6, 36)]]));
    expect([...byExercise(sessions)].map(([id, own]) => [id, own.length])).toEqual([
      [OUTDOOR, 2],
      [SQUAT, 1],
    ]);
  });
});

describe("records of each workout", () => {
  it("says what each one beat at the time, and nothing for a first time", () => {
    const records = recordsByWorkout(
      sessionsOf(workout("first", day(1), [SQUAT, [lift(60, 5)]]), workout("heavier", day(3), [SQUAT, [lift(70, 3)]]), workout("lighter", day(5), [SQUAT, [lift(65, 3)]]), workout("more reps", day(7), [SQUAT, [lift(70, 8)]])),
    );
    expect([...records.keys()].toSorted()).toEqual(["heavier", "more reps"]);
    expect(records.get("heavier")).toEqual([{ exerciseId: SQUAT, measure: "weight", value: 70_000 }]);
    expect(records.get("more reps")).toEqual([{ exerciseId: SQUAT, measure: "oneRepMax", value: 88_667 }]);
  });

  it("lists several records of one run without repeating its longer time", () => {
    const records = recordsByWorkout(sessionsOf(workout("a", day(1), [OUTDOOR, [run(5, 30, 12)]]), workout("b", day(2), [OUTDOOR, [run(8, 44, 14)]])));
    expect(records.get("b")?.map((r) => r.measure)).toEqual(["distance", "pace", "topSpeed"]);
  });

  it("follows the date of a workout, not the order it was written down", () => {
    const moved = sessionsOf(workout("light", day(9), [SQUAT, [lift(60, 1)]]), workout("heavy", day(2), [SQUAT, [lift(80, 1)]]));
    expect(recordsByWorkout(moved).size).toBe(0);
  });

  it("does not treat a first weight after plates as a record", () => {
    const records = recordsByWorkout(sessionsOf(workout("a", day(1), [SQUAT, [byPlates(7, 10)]]), workout("b", day(2), [SQUAT, [lift(60, 5)]]), workout("c", day(3), [SQUAT, [byPlates(8, 5)]])));
    expect([...records]).toEqual([["c", [{ exerciseId: SQUAT, measure: "plates", value: 8 }]]]);
  });
});
