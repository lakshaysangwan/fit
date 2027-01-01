import { describe, expect, it } from "vitest";
import { detailsOf, needsTidying, problemsIn, suggestedDetails, tidied, withDetails } from "@/lib/pastWorkout";
import type { Workout } from "@shared/schemas";

const at = (day: number, hour: number, minute = 0, second = 0) => new Date(2027, 0, day, hour, minute, second).getTime();
const NOW = at(13, 9);
const workout: Workout = { name: "Push", startedAt: at(12, 18, 5, 42), finishedAt: at(12, 18, 57, 12), routineId: "r", notes: "Felt good", entries: [] };
const details = detailsOf(workout);

describe("the details of a past workout", () => {
  it("are shown in local time and whole minutes", () => {
    expect(details).toEqual({ name: "Push", date: "2027-01-12", time: "18:05", minutes: "52", notes: "Felt good" });
  });

  it("change nothing when nothing was changed, not even the seconds", () => {
    expect(withDetails(workout, details)).toEqual(workout);
  });

  it("keep the length when the workout moves to another day", () => {
    const moved = withDetails(workout, { ...details, date: "2027-01-11" });
    expect(moved.startedAt).toBe(at(11, 18, 5));
    expect(moved.finishedAt! - moved.startedAt).toBe(workout.finishedAt! - workout.startedAt);
  });

  it("keep the start when only the length changes", () => {
    const longer = withDetails(workout, { ...details, minutes: "75", name: " Push day ", notes: "" });
    expect(longer).toMatchObject({ startedAt: workout.startedAt, finishedAt: workout.startedAt + 75 * 60_000, name: "Push day", notes: "", routineId: "r" });
  });
});

describe("checking them", () => {
  it("accepts what came from a workout", () => expect(problemsIn(details, NOW)).toEqual({}));

  it.each([
    ["an empty name", { name: "  " }, ["name"]],
    ["no date", { date: "" }, ["date"]],
    ["no time", { time: "" }, ["time"]],
    ["a day to come", { date: "2027-01-14" }, ["date"]],
    ["later today", { date: "2027-01-13", time: "09:01" }, ["time"]],
    ["no length", { minutes: "" }, ["minutes"]],
    ["half a minute", { minutes: "0.5" }, ["minutes"]],
    ["more than a day", { minutes: "1441" }, ["minutes"]],
  ])("refuses %s", (_, change, fields) => expect(Object.keys(problemsIn({ ...details, ...change }, NOW))).toEqual(fields));
});

describe("a workout that was forgotten", () => {
  it("is suggested for yesterday at the time and length of the last one", () => {
    expect(suggestedDetails(workout, NOW)).toMatchObject({ date: "2027-01-12", time: "18:05", minutes: "52" });
    expect(suggestedDetails(undefined, at(1, 9))).toMatchObject({ date: "2026-12-31", time: "18:00", minutes: "60" });
  });
});

describe("tidying a corrected workout", () => {
  const set = (doneAt: number | null) => ({ weightG: 60_000, plates: null, reps: 5, durationS: null, distanceM: null, topSpeedMPerH: null, doneAt });
  const withSets = (...done: (number | null)[]): Workout => ({ ...workout, entries: [{ id: "e", exerciseId: "x", sets: done.map(set) }] });

  it("takes out what was never logged and keeps the day and the length", () => {
    const tidy = tidied(withSets(NOW, null, NOW));
    expect(tidy?.entries[0]?.sets).toHaveLength(2);
    expect(tidy).toMatchObject({ startedAt: workout.startedAt, finishedAt: workout.finishedAt });
  });

  it("is only needed when something is logged and something is not", () => {
    expect([withSets(NOW, null), withSets(NOW), withSets(null), withSets()].map(needsTidying)).toEqual([true, false, false, false]);
  });
});
