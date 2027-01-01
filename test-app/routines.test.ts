import { describe, expect, it } from "vitest";
import { addItems, changeSets, countWord, MAX_ITEMS, MAX_SETS, moveTo, pageInApp, putBack, type RoutineItem } from "@/lib/routines";
import { routineSchema, type Exercise, type Metric } from "@shared/schemas";

const item = (id: string, sets = 3): RoutineItem => ({ id, exerciseId: id, sets });
const exercise = (name: string, metric: Metric = "distance_duration"): Exercise => ({ name, metric, muscle: "", equipment: "" });
const ids = (items: RoutineItem[]) => items.map(({ id }) => id).join("");
const ABC = [item("a"), item("b"), item("c")];

describe("adding exercises", () => {
  const exerciseOf = (id: string) => exercise(id, id === "run" ? "distance_duration" : "weight_reps");

  it("plans one run, and a few sets of anything else", () => {
    expect(addItems([], ["squat", "run"], exerciseOf).map(({ exerciseId, sets }) => [exerciseId, sets])).toEqual([["squat", 3], ["run", 1]]);
  });

  it("stops where the server would refuse the routine", () => {
    const items = addItems([], Array.from({ length: MAX_ITEMS + 5 }, () => "squat"), exerciseOf);
    expect(items).toHaveLength(MAX_ITEMS);
    expect(() => routineSchema.parse({ name: "Long", sort: 0, items })).not.toThrow();
  });
});

describe("changing the number of sets", () => {
  it("changes only the one exercise", () => {
    expect(changeSets(ABC, "b", 1).map(({ sets }) => sets)).toEqual([3, 4, 3]);
  });

  it("stays between 1 and the most the server takes", () => {
    expect(changeSets([item("a", 1)], "a", -1)[0]!.sets).toBe(1);
    expect(changeSets([item("a", MAX_SETS)], "a", 1)[0]!.sets).toBe(MAX_SETS);
  });
});

describe("moving", () => {
  it.each([
    ["a", "c", "bca"],
    ["c", "a", "cab"],
    ["a", "b", "bac"],
    ["b", "b", "abc"],
  ])("puts %s in the place of %s", (id, placeOf, order) => {
    expect(ids(moveTo(ABC, id, placeOf))).toBe(order);
  });

  it("changes nothing when either one has gone", () => {
    expect(ids(moveTo(ABC, "x", "a"))).toBe("abc");
    expect(ids(moveTo(ABC, "a", "x"))).toBe("abc");
  });
});

describe("undoing a removal", () => {
  const withoutB = ABC.filter(({ id }) => id !== "b");

  it("puts the exercise back in its place", () => {
    expect(ids(putBack(withoutB, ABC[1]!, 1))).toBe("abc");
  });

  it("keeps what was changed after it", () => {
    const changed = [...changeSets(withoutB, "a", 2), item("d")];
    expect(putBack(changed, ABC[1]!, 1)).toEqual([item("a", 5), item("b"), item("c"), item("d")]);
  });

  it("works when its place is no longer there, and never twice", () => {
    expect(ids(putBack([], ABC[1]!, 1))).toBe("b");
    expect(ids(putBack(ABC, ABC[1]!, 1))).toBe("abc");
  });
});

describe("what the number counts", () => {
  it.each([
    [exercise("Barbell Squat", "weight_reps"), 1, "set"],
    [exercise("Plank", "duration"), 3, "sets"],
    [exercise("Run (Treadmill)"), 1, "run"],
    [exercise("Run (Treadmill)"), 5, "parts"],
    [exercise("Walk (Outdoor)"), 1, "walk"],
    [exercise("Elliptical"), 1, "session"],
  ])("%o × %i is a %s", (of, count, word) => {
    expect(countWord(of, count)).toBe(word);
  });
});

describe("the page to go back to", () => {
  it.each(["/", "/week", "/week?edit=1"])("accepts %s", (path) => expect(pageInApp(path)).toBe(path));
  it.each(["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "", null, undefined, 3])("refuses %s", (path) => expect(pageInApp(path)).toBeNull());
});
