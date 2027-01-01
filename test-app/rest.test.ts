import { describe, expect, it } from "vitest";
import type { Metric, Workout, WorkoutSet } from "@shared/schemas";
import { LINGER_S, restAt, restEndsAt, restingSince } from "@/lib/rest";
import { EMPTY_SET } from "@/lib/training";

const T = 1_000_000;
const done = (doneAt: number): WorkoutSet => ({ ...EMPTY_SET, reps: 5, doneAt });
const open: WorkoutSet = { ...EMPTY_SET, reps: 5 };
const workout = (...entries: [exerciseId: string, sets: WorkoutSet[], skipped?: boolean][]): Workout => ({
  name: "W",
  startedAt: 0,
  finishedAt: null,
  routineId: null,
  notes: "",
  entries: entries.map(([exerciseId, sets, skipped], i) => ({ id: `e${i}`, exerciseId, sets, ...(skipped && { skipped }) })),
});
const metricOf = (id: string): Metric => (id === "run" ? "distance_duration" : "reps");

describe("what the rest counts from", () => {
  it("is the set logged last, wherever it is in the list", () => {
    expect(restingSince(workout(["a", [done(T + 5), open]], ["b", [done(T), open]]), metricOf)).toBe(T + 5);
  });
  it("is nothing before the first set, after a run, and once everything is done", () => {
    expect(restingSince(workout(["a", [open]]), metricOf)).toBeNull();
    expect(restingSince(workout(["a", [done(T), open]], ["run", [done(T + 5)]]), metricOf)).toBeNull();
    expect(restingSince(workout(["a", [done(T)]]), metricOf)).toBeNull();
    expect(restingSince(workout(["a", [done(T)]], ["b", [open], true]), metricOf)).toBeNull();
  });
});

describe("the countdown", () => {
  const at = (seconds: number, change: Parameters<typeof restAt>[2] = null, restS = 90) => restAt(T, restS, change, T + seconds * 1_000);

  it("counts down and says when it is over, for a while", () => {
    expect(at(0)).toMatchObject({ leftS: 90, isOver: false });
    expect(at(89.2)).toMatchObject({ leftS: 1, isOver: false });
    expect(at(90)).toMatchObject({ leftS: 0, isOver: true });
    expect(at(90 + LINGER_S - 1)).toMatchObject({ leftS: 0, isOver: true });
    expect(at(90 + LINGER_S)).toBeNull();
  });
  it("keeps added time, and stays away once skipped", () => {
    expect(at(60, { since: T, extraS: 60, isSkipped: false })).toMatchObject({ leftS: 90, totalS: 150 });
    expect(at(10, { since: T, extraS: 0, isSkipped: true })).toBeNull();
  });
  it("forgets those changes at the next set", () => {
    expect(at(10, { since: T - 1, extraS: 60, isSkipped: true })).toMatchObject({ leftS: 80, totalS: 90 });
  });
  it("is off when the rest is set to zero", () => expect(at(0, null, 0)).toBeNull());
});

describe("when the phone should ring", () => {
  it("is the end of the rest, with the time that was added to it", () => {
    expect(restEndsAt(T, 90, null)).toBe(T + 90_000);
    expect(restEndsAt(T, 90, { since: T, extraS: 30, isSkipped: false })).toBe(T + 120_000);
    expect(restEndsAt(T, 90, { since: T - 1, extraS: 30, isSkipped: true })).toBe(T + 90_000);
  });
  it("is never without a rest", () => {
    expect(restEndsAt(null, 90, null)).toBeNull();
    expect(restEndsAt(T, 0, null)).toBeNull();
    expect(restEndsAt(T, 90, { since: T, extraS: 0, isSkipped: true })).toBeNull();
  });
});
