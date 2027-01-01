import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";
import { EMPTY_SET } from "@/lib/training";
import type { Exercise, Metric, Workout, WorkoutSet } from "@shared/schemas";

const SETTINGS = { weightUnit: "kg", distanceUnit: "km", restS: 90 } as const;
const IN_US_UNITS = { weightUnit: "lb", distanceUnit: "mi", restS: 90 } as const;
const exerciseOf =
  (name: string, metric: Metric = "weight_reps") =>
  (): Exercise => ({ name, metric, muscle: "", equipment: "" });

const workout = (...sets: Partial<WorkoutSet>[]): Workout => ({
  name: "Legs",
  startedAt: new Date(2027, 0, 4, 18, 5).getTime(),
  finishedAt: new Date(2027, 0, 4, 19, 0).getTime(),
  routineId: null,
  notes: "",
  entries: [{ id: "e", exerciseId: "x", sets: sets.map((set) => ({ ...EMPTY_SET, doneAt: 1, ...set })) }],
});
const lines = (csv: string) => csv.split("\r\n");

describe("csv export", () => {
  it("writes one line per set", () => {
    const [header, byWeight, byPlates, ...others] = lines(toCsv([workout({ weightG: 62_500, reps: 5 }, { plates: 7, reps: 10 })], exerciseOf("Squat, back"), SETTINGS));
    expect(header).toBe("Date,Workout,Exercise,Set,Weight (kg),Added weight (kg),Plates,Reps,Distance (km),Seconds,Top speed (km/h),Notes");
    expect(byWeight).toBe('2027-01-04 18:05,Legs,"Squat, back",1,62.5,,,5,,,,');
    expect(byPlates).toBe('2027-01-04 18:05,Legs,"Squat, back",2,,,7,10,,,,');
    expect(others).toEqual([]);
  });

  it("leaves out sets that were planned but never done", () => {
    expect(lines(toCsv([workout({ weightG: 60_000, reps: 5, doneAt: null }, { weightG: 62_500, reps: 5 })], exerciseOf("Squat"), SETTINGS)).slice(1)).toEqual(["2027-01-04 18:05,Legs,Squat,1,62.5,,,5,,,,"]);
  });

  it("keeps the weight added to a pull-up apart from a weight lifted", () => {
    const [, line] = lines(toCsv([workout({ weightG: 10_000, reps: 6 })], exerciseOf("Pull-Up", "reps"), SETTINGS));
    expect(line).toBe("2027-01-04 18:05,Legs,Pull-Up,1,,10,,6,,,,");
  });

  it("writes the top speed of a run in the unit of the settings", () => {
    const run = workout({ distanceM: 5_000, durationS: 1_800, topSpeedMPerH: 14_000 });
    expect(lines(toCsv([run], exerciseOf("Run", "distance_duration"), SETTINGS))[1]).toBe("2027-01-04 18:05,Legs,Run,1,,,,,5,1800,14,");
    const [header, line] = lines(toCsv([run], exerciseOf("Run", "distance_duration"), IN_US_UNITS));
    expect(header).toContain("Top speed (mph)");
    expect(line).toBe("2027-01-04 18:05,Legs,Run,1,,,,,3.11,1800,8.7,");
  });

  it("stops spreadsheets from running text as a formula", () => {
    const evil = { ...workout({ weightG: 1_000, reps: 1 }), name: '=HYPERLINK("http://evil")' };
    expect(toCsv([evil], exerciseOf("Squat"), SETTINGS)).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });
});
