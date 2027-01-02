import { describe, expect, it } from "vitest";
import type { WorkoutEntry, WorkoutSet } from "@shared/schemas";
import { activityOf, nameAndPlace, addUp, formatAverage, formatTotal, nextPart, partAt, runTotal } from "@/lib/parts";
import { offeredRun, runModeOf, withNextPart } from "@/lib/runMode";
import { distanceAt, EMPTY_SET, isSteady } from "@/lib/training";

const part = (kmPerHour: number, minutes: number, doneAt: number | null = 1): WorkoutSet => ({ ...EMPTY_SET, ...partAt(kmPerHour * 1_000, minutes * 60), doneAt });
const whole = (km: number, minutes: number, doneAt: number | null = null): WorkoutSet => ({ ...EMPTY_SET, distanceM: km * 1_000, durationS: minutes * 60, doneAt });
const entry = (...sets: WorkoutSet[]): WorkoutEntry => ({ id: "e", exerciseId: "run", sets });
const workout = (...sets: WorkoutSet[]) => ({ name: "", startedAt: 0, finishedAt: null, routineId: null, notes: "", entries: [entry(...sets)] });

describe("a run in parts", () => {
  const intervals = [part(8, 5), part(12, 2), part(6, 3)];

  it("works the distance out from speed and time", () => {
    expect(part(12, 2).distanceM).toBe(400);
    expect(intervals.every(isSteady)).toBe(true);
    expect(partAt(null, 60).distanceM).toBeNull();
    expect(partAt(8_000, null).distanceM).toBeNull();
  });

  it("adds up what was done, and not what is still planned", () => {
    expect(formatTotal(runTotal([...intervals, part(12, 2, null)]), "km")).toBe("1.37 km in 10:00");
    expect(addUp([part(12, 2, null)]).distanceM).toBe(distanceAt(12_000, 120));
  });

  it("offers last time's next part, or else the other speed", () => {
    expect(nextPart(intervals.slice(0, 1), intervals)).toEqual(intervals[1]);
    expect(nextPart([part(12, 1), part(6, 2)], [])).toEqual(part(12, 1));
    expect(nextPart([part(12, 1)], [whole(5, 30), whole(3, 20)])).toEqual(part(12, 1));
  });

  it("offers another part after each one, until there are as many as last time", () => {
    const after = (sets: WorkoutSet[], last: WorkoutSet[]) => withNextPart(workout(...sets), "e", "parts", last).entries[0]!.sets;
    expect(after(intervals.slice(0, 1), [])).toHaveLength(2);
    expect(after(intervals.slice(0, 2), intervals)).toHaveLength(3);
    expect(after(intervals, intervals)).toHaveLength(3);
    expect(after([part(8, 5), part(12, 2, null)], [])).toHaveLength(2);
  });

  it("has no more parts when it was written down as a whole", () => {
    expect(withNextPart(workout(whole(5, 30, 1)), "e", "whole", []).entries[0]!.sets).toHaveLength(1);
  });
});

describe("switching between a whole run and parts", () => {
  const planned = [part(8, 5, null), part(12, 2, null)];

  it("starts out like last time", () => {
    expect(runModeOf(entry(...planned), {})).toBe("parts");
    expect(runModeOf(entry(whole(5, 30)), {})).toBe("whole");
    expect(runModeOf(entry(whole(5, 30)), { e: "parts" })).toBe("parts");
  });

  it("makes one run of last time's parts, and a blank part of a whole run", () => {
    expect(offeredRun(entry(...planned), "whole").sets).toEqual([{ ...EMPTY_SET, distanceM: 1_067, durationS: 420 }]);
    expect(offeredRun(entry(whole(5, 30)), "parts").sets).toEqual([EMPTY_SET]);
  });

  it("changes nothing when it already fits, or once something is logged", () => {
    for (const [run, mode] of [[entry(...planned), "parts"], [entry(whole(5, 30)), "whole"], [entry(part(8, 5), part(8, 5, null)), "whole"]] as const) {
      expect(offeredRun(run, mode)).toBe(run);
    }
  });
});

describe("words and averages", () => {
  it.each([
    ["Run (Treadmill)", "run"],
    ["Walk (Treadmill)", "walk"],
    ["Trail Running/Walking", "run"],
    ["Cycling (Outdoor)", "ride"],
    ["Fan Bike", "ride"],
    ["Rowing Machine", "row"],
    ["Swim (Freestyle)", "swim"],
    ["Hike", "walk"],
    ["Elliptical", "activity"],
  ])("calls %s a %s", (name, activity) => expect(activityOf(name)).toBe(activity));

  it("shows pace and speed once both distance and time are there", () => {
    expect(formatAverage(whole(5, 28), "km")).toBe("5:36 /km · 10.7 km/h");
    expect(formatAverage({ distanceM: 5_000, durationS: null }, "km")).toBeNull();
  });
});

describe("the place of a run", () => {
  it("is apart from its name, and only where there is one", () => {
    expect(nameAndPlace("Run (Treadmill)")).toEqual({ name: "Run", place: "Treadmill" });
    expect(nameAndPlace("Walk (Outdoor)")).toEqual({ name: "Walk", place: "Outdoor" });
    expect(nameAndPlace("Dip (Assisted)")).toEqual({ name: "Dip (Assisted)", place: null });
  });
});
