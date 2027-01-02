import { describe, expect, it } from "vitest";
import { addRoutine, addSet, dropPlanned, lastLogged, logSet, moveEntry, moveItem, nextTarget, removeEntry, removeSet, replaceEntry, restore, shiftTarget, skipEntry, unlogSet, whatIsAt } from "@/lib/editing";
import { EMPTY_SET } from "@/lib/training";
import type { Workout, WorkoutSet } from "@shared/schemas";

const set = (kg: number | null, reps: number | null, doneAt: number | null = null): WorkoutSet => ({
  ...EMPTY_SET,
  weightG: kg === null ? null : kg * 1_000,
  reps,
  doneAt,
});
const byPlates = (plates: number, reps: number, doneAt: number | null = null): WorkoutSet => ({ ...EMPTY_SET, plates, reps, doneAt });
const workout = (...entries: WorkoutSet[][]): Workout => ({
  name: "W",
  startedAt: 0,
  finishedAt: null,
  routineId: null,
  notes: "",
  entries: entries.map((sets, i) => ({ id: `e${i}`, exerciseId: `x${i}`, sets })),
});
const at = (entry: number, index: number) => ({ entryId: `e${entry}`, index });

describe("logging a set", () => {
  it("carries a new weight to the sets planned at the old one, and leaves the rest alone", () => {
    const before = workout([set(60, 8), set(60, 8), set(50, 12)]);
    expect(logSet(before, at(0, 0), set(62.5, 7), 9).entries[0]!.sets).toEqual([set(62.5, 7, 9), set(62.5, 8), set(50, 12)]);
  });

  it("fills empty planned sets with the numbers just used", () => {
    const before = workout([set(null, null), set(null, null)]);
    expect(logSet(before, at(0, 0), set(40, 10), 9).entries[0]!.sets[1]).toEqual(set(40, 10));
  });

  it("carries a new plate count on like a new weight", () => {
    const before = workout([byPlates(6, 10), byPlates(6, 10), byPlates(4, 12), set(null, null)]);
    expect(logSet(before, at(0, 0), byPlates(7, 8), 9).entries[0]!.sets).toEqual([byPlates(7, 8, 9), byPlates(7, 10), byPlates(4, 12), byPlates(7, 8)]);
  });

  it("carries a switch between weight and plates on without leaving both behind", () => {
    const planned = [set(60, 8), set(60, 8), set(50, 12)];
    const toPlates = logSet(workout(planned), at(0, 0), byPlates(7, 8), 9);
    expect(toPlates.entries[0]!.sets).toEqual([byPlates(7, 8, 9), byPlates(7, 8), set(50, 12)]);
    const andBack = logSet(workout([byPlates(7, 8), byPlates(7, 8), byPlates(5, 12)]), at(0, 0), set(60, 8), 9);
    expect(andBack.entries[0]!.sets).toEqual([set(60, 8, 9), set(60, 8), byPlates(5, 12)]);
  });

  it("does not take a planned plate count for an empty set", () => {
    const before = workout([set(60, 8), { ...EMPTY_SET, plates: 7 }]);
    expect(logSet(before, at(0, 0), set(62.5, 8), 9).entries[0]!.sets[1]).toEqual({ ...EMPTY_SET, plates: 7 });
  });

  it("corrects a finished set without touching later sets or its time", () => {
    const before = workout([set(60, 8, 5), set(60, 8)]);
    expect(logSet(before, at(0, 0), set(70, 8), 9).entries[0]!.sets).toEqual([set(70, 8, 5), set(60, 8)]);
  });

  it("never changes the workout it was given", () => {
    const before = workout([set(60, 8)]);
    const copy = structuredClone(before);
    logSet(before, at(0, 0), set(70, 8), 9);
    expect(before).toEqual(copy);
    expect(logSet(before, at(0, 7), set(70, 8), 9)).toEqual(copy);
  });
});

describe("changing the plan", () => {
  it("adds a set like the last one", () => {
    expect(addSet(workout([set(60, 8, 5)]), "e0").entries[0]!.sets).toEqual([set(60, 8, 5), set(60, 8)]);
  });

  it("removes an exercise together with its last set", () => {
    const before = workout([set(60, 8)], [set(40, 5), set(40, 5)]);
    expect(removeSet(before, at(0, 0)).entries.map((e) => e.id)).toEqual(["e1"]);
    expect(removeSet(before, at(1, 0)).entries[1]!.sets).toHaveLength(1);
  });

  it("does another exercise instead, and keeps the sets that were done", () => {
    const replacement = { id: "new", exerciseId: "other", sets: [set(20, 10)] };
    const before = workout([set(60, 8, 5), set(60, 8)], [set(40, 5)]);
    expect(replaceEntry(before, "e0", replacement).entries).toEqual([{ ...before.entries[0]!, sets: [set(60, 8, 5)] }, replacement, before.entries[1]]);
    expect(replaceEntry(before, "e1", replacement).entries).toEqual([before.entries[0], replacement]);
  });

  it("ends a run by dropping the part that was still planned", () => {
    expect(dropPlanned(workout([set(1, 1, 5), set(1, 1)]), "e0").entries[0]!.sets).toEqual([set(1, 1, 5)]);
  });

  it("moves items and stops at the ends", () => {
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});

describe("taking something back", () => {
  it("marks a set as not done and keeps its numbers", () => {
    expect(unlogSet(workout([set(60, 8, 5), set(60, 8, 6)]), at(0, 0)).entries[0]!.sets).toEqual([set(60, 8), set(60, 8, 6)]);
  });

  it("puts an exercise back at its place, and keeps the sets logged in the meantime", () => {
    const before = workout([set(60, 8)], [set(40, 5)], [set(20, 12)]);
    const removed = whatIsAt(before, "e1")!;
    const loggedSince = logSet(removeEntry(before, "e1"), at(0, 0), set(60, 8), 9);
    const after = restore(loggedSince, removed);
    expect(after.entries.map((e) => e.id)).toEqual(["e0", "e1", "e2"]);
    expect(after.entries[0]!.sets[0]!.doneAt).toBe(9);
  });

  it("puts a set back between the others", () => {
    const before = workout([set(1, 1), set(2, 2), set(3, 3)]);
    const removed = whatIsAt(before, "e0", 1)!;
    const after = restore(logSet(removeSet(before, at(0, 1)), at(0, 1), set(3, 3), 9), removed);
    expect(after.entries[0]!.sets).toEqual([set(1, 1), set(2, 2), set(3, 3, 9)]);
  });

  it("brings the exercise back with a set that was its only one, and nothing else", () => {
    const before = workout([set(1, 1)], [set(2, 2)]);
    expect(restore(removeSet(before, at(0, 0)), whatIsAt(before, "e0", 0)!)).toEqual(before);
    expect(whatIsAt(before, "gone")).toBeNull();
  });

  it("keeps pointing at the same set when one before it goes or comes back", () => {
    expect(shiftTarget(at(0, 2), at(0, 1), -1)).toEqual(at(0, 1));
    expect(shiftTarget(at(0, 1), at(0, 1), 1)).toEqual(at(0, 1));
    expect(shiftTarget(at(1, 2), at(0, 1), -1)).toEqual(at(1, 2));
    expect(shiftTarget(null, at(0, 1), -1)).toBeNull();
  });
});

describe("leaving an exercise out for today", () => {
  const open = set(1, 1);

  it("is not offered again until it is taken back", () => {
    const skipped = skipEntry(workout([open], [open]), "e0", true);
    expect(nextTarget(skipped, null)).toEqual(at(1, 0));
    expect(nextTarget(logSet(skipped, at(1, 0), open, 9), at(1, 0))).toBeNull();
    expect(skipEntry(skipped, "e0", false)).toEqual(workout([open], [open]));
  });

  it("ends when a set of it is logged after all", () => {
    expect(logSet(skipEntry(workout([open]), "e0", true), at(0, 0), open, 9).entries[0]).not.toHaveProperty("skipped");
  });
});

describe("where someone left off", () => {
  it("is the set logged last", () => {
    expect(lastLogged(workout([set(1, 1, 5)], [set(1, 1, 9), set(1, 1, 7)]))).toEqual(at(1, 0));
    expect(lastLogged(workout([set(1, 1)]))).toBeNull();
  });
  it("moves with its exercise", () => expect(moveEntry(workout([set(1, 1)], [set(2, 2)]), "e1", -1).entries.map((e) => e.id)).toEqual(["e1", "e0"]));
});

describe("what comes next", () => {
  const done = set(1, 1, 1);
  const open = set(1, 1);

  it("starts at the first open set", () => expect(nextTarget(workout([done, open], [open]), null)).toEqual(at(0, 1)));
  it("stays with the exercise until it is finished", () => expect(nextTarget(workout([open], [open, done, open]), at(1, 1))).toEqual(at(1, 2)));
  it("goes back to a set skipped in the same exercise", () => expect(nextTarget(workout([open, done], [open]), at(0, 1))).toEqual(at(0, 0)));
  it("moves on to the next exercise, then to ones skipped earlier", () => {
    expect(nextTarget(workout([open], [done], [open]), at(1, 0))).toEqual(at(2, 0));
    expect(nextTarget(workout([open], [done], [done]), at(2, 0))).toEqual(at(0, 0));
  });
  it("is nothing once everything is done", () => expect(nextTarget(workout([done]), at(0, 0))).toBeNull());
});

describe("adding a routine", () => {
  const push = { id: "push", name: "Push" };
  const planned = [0, 1, 2].map((i) => ({ id: `p${i}`, exerciseId: `x${i}`, sets: [set(50, 8)] }));

  it("makes an empty workout that routine, with every exercise in it", () => {
    expect(addRoutine(workout(), push, planned)).toMatchObject({ routineId: "push", name: "Push", entries: planned });
  });

  it("adds only what is missing later on, also after a double tap, and the workout stays what it was", () => {
    const before = workout([set(60, 8, 5)]);
    const after = addRoutine(before, push, planned);
    expect(after).toEqual({ ...before, entries: [...before.entries, planned[1], planned[2]] });
    expect(addRoutine(after, push, planned.map((entry) => ({ ...entry, id: `${entry.id}-again` })))).toEqual(after);
  });
});
