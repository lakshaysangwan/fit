import { describe, expect, it } from "vitest";
import type { Workout, WorkoutSet } from "@shared/schemas";
import { draftFor, shifted, withDrafts, without } from "@/lib/drafts";
import { EMPTY_SET } from "@/lib/training";

const at = (entryId: string, index: number) => ({ entryId, index });
const drafts = { "a/0": { reps: 1 }, "a/1": { reps: 2 }, "a/2": { reps: 3 }, "b/1": { reps: 9 } };

describe("numbers that were typed but not logged", () => {
  it("stay with their set when one before it is removed, and when it comes back", () => {
    const removed = shifted(without(drafts, at("a", 1)), at("a", 1), -1);
    expect(removed).toEqual({ "a/0": { reps: 1 }, "a/1": { reps: 3 }, "b/1": { reps: 9 } });
    expect(shifted(removed, at("a", 1), 1)).toEqual({ "a/0": { reps: 1 }, "a/2": { reps: 3 }, "b/1": { reps: 9 } });
  });

  it("show in the list for sets to do, and never over what was logged", () => {
    const set = (reps: number, doneAt: number | null): WorkoutSet => ({ ...EMPTY_SET, reps, doneAt });
    const workout: Workout = { name: "", startedAt: 0, finishedAt: null, routineId: null, notes: "", entries: [{ id: "a", exerciseId: "x", sets: [set(8, 5), set(8, null)] }] };
    expect(withDrafts(workout, drafts).entries[0]!.sets).toEqual([set(8, 5), set(2, null)]);
    expect(withDrafts(workout, {})).toBe(workout);
  });

  it("are empty for a set nobody touched", () => expect(draftFor(drafts, at("b", 0))).toEqual({}));
});
