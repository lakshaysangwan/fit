import { describe, expect, it } from "vitest";
import { byMonth, repeatedNames, searchWorkouts, withName } from "@/lib/historyList";
import type { Saved } from "@/lib/training";
import type { Exercise, Routine, Workout } from "@shared/schemas";

const at = (month: number, day: number) => new Date(2026, month - 1, day, 18).getTime();
const workout = (name: string, startedAt: number, routineId: string | null = null): Saved<Workout> => ({ id: `${name}${startedAt}`, name, startedAt, finishedAt: startedAt, routineId, notes: "", entries: [] });
const routines: Saved<Routine>[] = [{ id: "push", name: "Push day", sort: 0, items: [] }];
const finished = [workout("Push", at(12, 9), "push"), workout("Run", at(12, 7)), workout("Push", at(12, 2), "push"), workout("Run", at(11, 30)), workout("Push", at(11, 2), "push"), workout("Yoga", at(10, 2)), workout("Legs", at(10, 1), "deleted")];

describe("finding a workout", () => {
  it("offers the names that come back, most used first, under the routine's name of today", () => {
    expect(repeatedNames(finished, routines)).toEqual([
      { name: "Push day", count: 3 },
      { name: "Run", count: 2 },
    ]);
  });

  it("shows only those, or everything", () => {
    expect(withName(finished, routines, "Push day")).toHaveLength(3);
    expect(withName(finished, routines, "Run").every((w) => w.name === "Run")).toBe(true);
    expect(withName(finished, routines, null)).toBe(finished);
  });

  it("puts them under their month, newest first", () => {
    expect(byMonth(finished).map(({ workouts }) => workouts.length)).toEqual([3, 2, 2]);
    expect(byMonth([])).toEqual([]);
  });
});

describe("searching the history", () => {
  const exercises: Record<string, Exercise> = {
    bench: { name: "Barbell Bench Press", metric: "weight_reps", muscle: "chest", equipment: "barbell" },
    own: { name: "Sled drag", metric: "reps", muscle: "", equipment: "" },
  };
  const exerciseOf = (id: string) => exercises[id] ?? { name: "Unknown", metric: "reps", muscle: "", equipment: "" };
  const doing = (base: Saved<Workout>, ...ids: string[]): Saved<Workout> => ({ ...base, entries: ids.map((exerciseId, i) => ({ id: String(i), exerciseId, sets: [] })) });
  const push = doing(workout("Push", at(12, 9), "push"), "bench", "own", "bench");
  const benchDay = doing(workout("Bench day", at(11, 2)), "bench");
  const yoga = workout("Yoga", at(10, 2));
  const all = [push, benchDay, yoga];
  const find = (query: string) => searchWorkouts(all, routines, exerciseOf, query);

  it("finds workouts by exercise, and says which one when the name does not", () => {
    const { workouts, through } = find("bench");
    expect(workouts).toEqual([push, benchDay]);
    expect([...through]).toEqual([[push.id, ["Barbell Bench Press"]]]);
  });

  it("knows the same words as the exercise search, and custom exercises", () => {
    expect(find("bb chest").workouts).toEqual([push, benchDay]);
    expect(find("sled").through.get(push.id)).toEqual(["Sled drag"]);
  });

  it("finds a routine by its name of today, and a month", () => {
    expect(find("push day")).toEqual({ workouts: [push], through: new Map() });
    expect(find("october").workouts).toEqual([yoga]);
  });

  it("shows everything without a search, and nothing when nothing matches", () => {
    expect(find("  ").workouts).toBe(all);
    expect(find("zzz").workouts).toEqual([]);
  });
});
