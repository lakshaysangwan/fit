import { describe, expect, it } from "vitest";
import type { Exercise, Metric, Settings, WorkoutSet } from "@shared/schemas";
import { describeLast, describeSet, missingIn, nameOfSet, tidySet } from "@/lib/logText";
import { partAt } from "@/lib/parts";
import { EMPTY_SET } from "@/lib/training";

const exercise = (metric: Metric, name = "X"): Exercise => ({ name, metric, muscle: "", equipment: "" });
const set = (part: Partial<WorkoutSet>): WorkoutSet => ({ ...EMPTY_SET, ...part });
const units: Settings = { weightUnit: "kg", distanceUnit: "km", restS: 90 };
const RUN = exercise("distance_duration", "Run (Outdoor)");

describe("what is still missing", () => {
  it.each<[string, Partial<WorkoutSet>, Metric, "whole" | "parts", string[]]>([
    ["everything", {}, "weight_reps", "whole", ["weight", "reps"]],
    ["the reps", { weightG: 60_000 }, "weight_reps", "whole", ["reps"]],
    ["the plates, when those are counted", { plates: 0 }, "weight_reps", "whole", ["plates", "reps"]],
    ["nothing, with no weight on a machine", { weightG: 0, reps: 8 }, "weight_reps", "whole", []],
    ["nothing, with a distance only", { distanceM: 5_000 }, "distance_duration", "whole", []],
    ["the time of a part", { topSpeedMPerH: 8_000 }, "distance_duration", "parts", ["time"]],
    ["the time of a hold", {}, "duration", "whole", ["a time"]],
  ])("is %s", (_, part, metric, mode, missing) => expect(missingIn(set(part), exercise(metric), mode)).toEqual(missing));
});

describe("storing a set", () => {
  it("leaves out what was opened but not filled in", () => {
    expect(tidySet(set({ weightG: 0, reps: 8 }), exercise("reps")).weightG).toBeNull();
    expect(tidySet(set({ topSpeedMPerH: 0 }), RUN).topSpeedMPerH).toBeNull();
    expect(tidySet(set({ weightG: 0, reps: 8 }), exercise("weight_reps")).weightG).toBe(0);
  });
});

describe("words", () => {
  it("says part for a run, and run when there is only one", () => {
    expect(nameOfSet(RUN, 0, 1, "whole")).toBe("run");
    expect(nameOfSet(RUN, 0, 1, "parts")).toBe("part 1");
    expect(nameOfSet(RUN, 1, 2, "whole")).toBe("part 2");
    expect(nameOfSet(exercise("weight_reps"), 1, 3, "whole")).toBe("set 2");
  });

  it("describes sets, parts and blanks", () => {
    expect(describeSet(set({}), exercise("weight_reps"), units)).toBe("Not done yet");
    expect(describeSet(set({ plates: 7, reps: 8 }), exercise("weight_reps"), units)).toBe("7 plates × 8");
    expect(describeSet(set({ weightG: 10_000, reps: 5 }), exercise("reps"), units)).toBe("+10 kg × 5");
    expect(describeSet(set(partAt(12_000, 120)), RUN, units)).toBe("12 km/h for 2:00");
  });

  it("compares with the same set last time, and with the whole run", () => {
    const at = Date.now() - 4 * 86_400_000;
    const done = (part: Partial<WorkoutSet>) => set({ ...part, doneAt: 1 });
    expect(describeLast({ at, sets: [done({ weightG: 70_000, reps: 8 })] }, 2, exercise("weight_reps"), units)).toBe("Last time: 70 kg × 8, 4 days ago");
    expect(describeLast({ at, sets: [done(partAt(8_000, 300)), done(partAt(12_000, 120))] }, 1, RUN, units)).toBe("Last time: 1.07 km in 7:00, 4 days ago");
  });
});
