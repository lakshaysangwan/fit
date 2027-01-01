import { describe, expect, it } from "vitest";
import library from "@/data/exercise-library.json";
import { searchExercises } from "@/lib/search";
import type { Saved } from "@/lib/training";
import { exerciseSchema, type Exercise } from "@shared/schemas";

const all = library as Saved<Exercise>[];
const names = (query: string) => searchExercises(all, query).map((e) => e.name);

describe("exercise library", () => {
  it("is valid and has no repeated ids", () => {
    for (const exercise of all) expect(() => exerciseSchema.parse(exercise)).not.toThrow();
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
  });
});

describe("search", () => {
  it.each([
    ["bench", "Barbell Bench Press"],
    ["bb bench", "Barbell Bench Press"],
    ["db bench", "Dumbbell Bench Press"],
    ["dumbbell chest", "Dumbbell Bench Press"],
    ["incline bench", "Incline Dumbbell Press"],
    ["ohp", "Overhead Press"],
    ["military press", "Overhead Press"],
    ["rdl", "Romanian Deadlift"],
    ["dead lift", "Barbell Deadlift"],
    ["pull up", "Pull-Up"],
    ["pullup", "Pull-Up"],
    ["pull-ups", "Pull-Up"],
    ["chinup", "Chin-Up"],
    ["pushup", "Push-Up"],
    ["press ups", "Push-Up"],
    ["dips", "Dip"],
    ["crunch", "Crunches"],
    ["side raise", "Lateral Raise"],
    ["running", "Run (Outdoor)"],
    ["jog", "Run (Outdoor)"],
    ["run", "Run (Outdoor)"],
    ["treadmill", "Run (Treadmill)"],
    ["Cross trainer", "Elliptical"],
    ["bike", "Cycling (Outdoor)"],
    ["skipping", "Jump Rope"],
  ])("puts the one people mean first for %s", (query, name) => {
    expect(names(query)[0]).toBe(name);
  });

  it("matches words from their start, not in the middle", () => {
    expect(names("run").filter((name) => /crunch/i.test(name))).toEqual([]);
    expect(names("chin").filter((name) => /machine/i.test(name) && !/chin\b/i.test(name))).toEqual([]);
  });

  it("keeps a single letter with the word after it", () => {
    expect(names("t bar row")).toContain("Lying T-Bar Row");
    expect(names("t bar row")).not.toContain("Bent Over Two-Arm Long Bar Row");
  });

  it("finds nothing extra when a word is added", () => {
    const wide = new Set(names("press"));
    expect(names("press incline").every((name) => wide.has(name))).toBe(true);
  });

  it("keeps the given order, with the exact name on top", () => {
    const own: Saved<Exercise>[] = ["Run club", "Long run", "Run"].map((name) => ({ id: name, name, metric: "distance_duration", muscle: "cardio", equipment: "" }));
    expect(searchExercises(own, "run").map((e) => e.name)).toEqual(["Run", "Run club", "Long run"]);
  });

  it("shows everything for an empty search and nothing for nonsense", () => {
    expect(names("  ")).toHaveLength(all.length);
    expect(names("zzzz")).toHaveLength(0);
  });
});
