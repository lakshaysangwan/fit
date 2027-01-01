import { describe, expect, it } from "vitest";
import { chartOf } from "@/lib/chart";
import { periodOf } from "@/lib/periods";
import { trainingOf } from "@/lib/progress";
import { statsFor } from "@/lib/stats";
import { sessionsFrom } from "@/lib/totals";
import { EMPTY_SET, newestFirst, type Saved } from "@/lib/training";
import type { Exercise, Workout } from "@shared/schemas";

const METRIC = { weightUnit: "kg", distanceUnit: "km" } as const;
const SQUAT = "Barbell_Squat";
const exerciseOf = (): Exercise => ({ name: "Squat", metric: "weight_reps", muscle: "", equipment: "" });
const at = (month: number, day: number) => new Date(2026, month - 1, day, 18).getTime();
const workout = (startedAt: number, kg: number): Saved<Workout> => ({
  id: String(startedAt),
  name: "",
  startedAt,
  finishedAt: startedAt + 1,
  routineId: null,
  notes: "",
  entries: [{ id: "e", exerciseId: SQUAT, sets: [{ ...EMPTY_SET, weightG: kg * 1_000, reps: 5, doneAt: 1 }] }],
});
const workouts = [workout(at(10, 5), 90), workout(at(11, 2), 60), workout(at(11, 12), 80), workout(at(11, 12) + 1_000, 70), workout(at(12, 1), 100)].toSorted(newestFirst);
const ever = sessionsFrom(workouts, exerciseOf);
const stat = (id: string) => statsFor("weight_reps", SQUAT, ever).find((s) => s.id === id)!;
const november = periodOf({ kind: "month", on: at(11, 1) }, at(12, 20), at(10, 5));
const all = periodOf({ kind: "all", on: null }, at(12, 20), at(10, 5));

describe("the chart of a figure", () => {
  it("gives amounts a bar for each day, adding up what happened on the same one", () => {
    const chart = chartOf(stat("sum:lifted"), ever, november, METRIC)!;
    expect(chart.kind).toBe("bars");
    expect(chart.items).toHaveLength(30);
    expect(chart.items.flatMap(({ value, text }, i) => (value ? [[i + 1, text]] : []))).toEqual([
      [2, "300 kg"],
      [12, "750 kg"],
    ]);
  });

  it("gives bests a point for each workout of the period, from edge to edge", () => {
    const chart = chartOf(stat("best:weight"), ever, november, METRIC)!;
    expect(chart.items.map((item) => item.text)).toEqual(["60 kg", "80 kg", "70 kg"]);
    expect([chart.items[0]!.x, chart.items.at(-1)!.x]).toEqual([0, 1]);
  });

  it("marks the record of all time, and only in the period it was set", () => {
    expect(chartOf(stat("best:weight"), ever, november, METRIC)!.record).toBeNull();
    expect(chartOf(stat("best:weight"), ever, all, METRIC)!.record).toBe(4);
  });

  it("is missing when the period has nothing to draw", () => {
    const empty = periodOf({ kind: "month", on: at(9, 1) }, at(12, 20), at(9, 5));
    expect(chartOf(stat("best:weight"), ever, empty, METRIC)).toBeNull();
    expect(chartOf(stat("sum:lifted"), ever, empty, METRIC)).toBeNull();
  });
});

describe("working everything out", () => {
  const many = Array.from({ length: 300 }, (_, i) => workout(at(1, 1) + i * 86_400_000, 60 + (i % 40))).toSorted(newestFirst);

  it("happens once for the same workouts, even in a new list", () => {
    expect(trainingOf([...many], exerciseOf)).toBe(trainingOf([...many], exerciseOf));
  });

  it("happens again when a workout changed", () => {
    const before = trainingOf(many, exerciseOf);
    expect(trainingOf([{ ...many[0]! }, ...many.slice(1)], exerciseOf)).not.toBe(before);
  });
});
