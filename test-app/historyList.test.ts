import { describe, expect, it } from "vitest";
import { byMonth, repeatedNames, withName } from "@/lib/historyList";
import type { Saved } from "@/lib/training";
import type { Routine, Workout } from "@shared/schemas";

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
