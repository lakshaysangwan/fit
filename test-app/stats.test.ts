import { describe, expect, it } from "vitest";
import { countOf, formatChange, formatEfforts, formatPaceChange, realBest, SUMS } from "@/lib/figures";
import { bestPoint, changeText, comparison, firstStat, notesFor, overallStats, pointsOf, recordPoint, statsFor, trendText } from "@/lib/stats";
import { bestsOf, sessionsFrom, totalsOf } from "@/lib/totals";
import { EMPTY_SET, newestFirst, type Saved } from "@/lib/training";
import type { Exercise, Metric, Workout, WorkoutSet } from "@shared/schemas";

const METRIC = { weightUnit: "kg", distanceUnit: "km" } as const;
const US = { weightUnit: "lb", distanceUnit: "mi" } as const;
const SQUAT = "Barbell_Squat";
const RUN = "Running_Outdoor";
const METRICS: Record<string, Metric> = { [RUN]: "distance_duration", PullUp: "reps", Plank: "duration", Row: "distance_duration" };
const exerciseOf = (id: string): Exercise => ({ name: id, metric: METRICS[id] ?? "weight_reps", muscle: "", equipment: "" });

const lift = (kg: number, reps: number): Partial<WorkoutSet> => ({ weightG: kg * 1_000, reps });
const run = (km: number, minutes: number, topSpeedMPerH: number | null = null): Partial<WorkoutSet> => ({ distanceM: km * 1_000, durationS: minutes * 60, topSpeedMPerH });
const workout = (date: number, exerciseId: string, ...sets: Partial<WorkoutSet>[]): Saved<Workout> => {
  const startedAt = new Date(2026, 11, date, 18).getTime();
  return { id: `w${date}`, name: "", startedAt, finishedAt: startedAt + 3_600_000, routineId: null, notes: "", entries: [{ id: "e", exerciseId, sets: sets.map((set) => ({ ...EMPTY_SET, doneAt: 1, ...set })) }] };
};
const sessionsOf = (...workouts: Saved<Workout>[]) => sessionsFrom(workouts.toSorted(newestFirst), exerciseOf);
const ids = (stats: { id: string }[]) => stats.map((stat) => stat.id);
const labelled = (label: string, metric: Metric, exerciseId: string, ever: ReturnType<typeof sessionsOf>) => statsFor(metric, exerciseId, ever).find((stat) => stat.label === label)!;

describe("writing totals", () => {
  it.each([
    [0, METRIC, "0 kg"],
    [862_500, METRIC, "862.5 kg"],
    [12_450_400, METRIC, "12,450 kg"],
    [128_400_000, METRIC, "128.4 t"],
    [100_000_000, US, "220K lb"],
  ])("weight: %i g", (grams, units, text) => expect(SUMS.lifted.format(grams, units)).toBe(text));

  it("distance: exact while it is short, rounded once it is long", () => {
    expect(SUMS.distance.format(42_250, METRIC)).toBe("42.25 km");
    expect(SUMS.distance.format(412_340, METRIC)).toBe("412.3 km");
    expect(SUMS.distance.format(1_204_340, METRIC)).toBe("1,204 km");
    expect(SUMS.distance.format(16_093, US)).toBe("10 mi");
  });

  it("time: to the second for a few planks, without minutes for a hundred hours", () => {
    expect(SUMS.duration.format(270, METRIC)).toBe("4:30");
    expect(SUMS.duration.format(1_566, METRIC)).toBe("26 min");
    expect(SUMS.duration.format(5_400, METRIC)).toBe("1 h 30 min");
    expect(SUMS.trained.format(0, METRIC)).toBe("0 min");
    expect(SUMS.trained.format(400_000, METRIC)).toBe("111 h");
  });

  it("sets in a row share their weight, and a line never breaks inside a set", () => {
    const line = (metric: Metric, ...sets: Partial<WorkoutSet>[]) => formatEfforts(sets.map((set) => ({ ...EMPTY_SET, ...set })), metric, METRIC).replaceAll("\u00a0", "_");
    expect(line("weight_reps", lift(90, 8), lift(90, 7), lift(85, 8))).toBe("90_kg_×_8, 7 · 85_kg_×_8");
    expect(line("reps", { reps: 10 }, { reps: 9 }, { reps: 6, weightG: 5_000 }, { reps: 5, weightG: 5_000 })).toBe("10_reps, 9_reps, +5_kg_×_6, 5");
    expect(line("distance_duration", run(5, 30))).toBe("5_km_in_30:00, 6:00_/km");
  });

  it("counts runs as runs and everything else as workouts", () => {
    expect(countOf(totalsOf(sessionsOf(workout(1, RUN, run(5, 30)))), RUN)).toBe("1 run");
    expect(countOf(totalsOf(sessionsOf(workout(1, SQUAT, lift(60, 5)), workout(2, SQUAT, lift(60, 5)))), SQUAT)).toBe("2 workouts");
  });

  it("writes changes with a sign, and a pace as faster or slower in the chosen unit", () => {
    expect(formatChange("distance", 3_200, METRIC)).toBe("+3.2 km");
    expect(formatChange("workouts", -2, METRIC)).toBe("−2");
    expect(formatPaceChange(-12, METRIC)).toBe("0:12 faster");
    expect(formatPaceChange(12, US)).toBe("0:19 slower");
  });
});

describe("which figures an exercise shows", () => {
  it("starts with what was really lifted, and works when only plates were logged", () => {
    expect(ids(statsFor("weight_reps", SQUAT, sessionsOf(workout(1, SQUAT, lift(60, 5)))))).toEqual(["best:weight", "best:oneRepMax", "sum:lifted", "sum:workouts", "sum:sets", "sum:reps"]);
    const plates = sessionsOf(workout(1, SQUAT, { plates: 7, reps: 10 }));
    expect(ids(statsFor("weight_reps", SQUAT, plates))).toEqual(["best:plates", "sum:workouts", "sum:sets", "sum:reps"]);
  });

  it("starts a run with its distance and always mentions the top speed, entered or not", () => {
    const runs = sessionsOf(workout(1, RUN, run(5, 30)));
    const stats = statsFor("distance_duration", RUN, runs);
    expect(ids(stats)).toEqual(["sum:distance", "sum:outings", "sum:duration", "average:pace", "best:distance", "best:pace", "best:topSpeed"]);
    const topSpeed = stats.at(-1)!;
    expect(topSpeed.valueOf(runs)).toBeNull();
    expect(topSpeed.missing).toBe("None entered");
  });

  it("has no word like runs for a rowing machine", () => {
    expect(labelled("Workouts", "distance_duration", "Row", sessionsOf(workout(1, "Row", run(5, 30))))).toBeDefined();
  });

  it("leaves distance out of the overview of someone who never covers any", () => {
    expect(ids(overallStats(sessionsOf(workout(1, SQUAT, lift(60, 5)))))).toEqual(["sum:trained", "sum:workouts", "sum:lifted"]);
  });

  it("keeps the same figures when a period has none of them, and opens on one that has", () => {
    const ever = sessionsOf(workout(1, SQUAT, lift(60, 5)), workout(20, SQUAT, { plates: 7, reps: 10 }));
    const stats = statsFor("weight_reps", SQUAT, ever);
    expect(firstStat(stats, ever)?.id).toBe("best:weight");
    expect(firstStat(stats, ever.slice(0, 1))?.id).toBe("best:plates");
    expect(firstStat(stats, [])?.id).toBe("best:weight");
  });
});

describe("comparing with the period before", () => {
  const before = sessionsOf(workout(1, RUN, run(5, 30)), workout(3, RUN, run(5, 30)));
  const now = sessionsOf(workout(11, RUN, run(8, 44)), workout(13, RUN, run(5, 27.5)));
  const change = (label: string, earlier = before, units: typeof METRIC | typeof US = METRIC) => changeText(labelled(label, "distance_duration", RUN, now), now, earlier, units);

  it("says how much more, and whether a pace is faster", () => {
    expect(change("Distance")).toBe("+3 km");
    expect(change("Distance", before, US)).toBe("+1.86 mi");
    expect(change("Average pace")).toBe("0:30 faster");
    expect(change("Longest distance")).toBe("+3 km");
    expect(change("Runs")).toBe("Same");
    expect(comparison("+3 km", "1–10 Nov")).toBe("+3 km compared with 1–10 Nov");
    expect(comparison("Same", "1–10 Nov")).toBe("Same as 1–10 Nov");
  });

  it("says nothing when there is nothing to compare with", () => {
    expect(change("Distance", [])).toBeNull();
    expect(change("Top speed")).toBeNull();
    expect(comparison(null, "1–10 Nov")).toBeNull();
  });

  it("does not show a change too small to read", () => {
    const almost = sessionsOf(workout(1, RUN, run(5, 30.002)));
    expect(changeText(labelled("Average pace", "distance_duration", RUN, now), almost, before, METRIC)).toBe("Same");
  });
});

describe("points of a chart", () => {
  const sessions = sessionsOf(workout(1, SQUAT, lift(60, 5)), workout(5, SQUAT, { plates: 7, reps: 10 }), workout(9, SQUAT, lift(70, 5)), workout(12, SQUAT, lift(70, 5), lift(65, 8)));
  const heaviest = labelled("Heaviest weight", "weight_reps", SQUAT, sessions);

  it("are one for each workout that has the figure, oldest first", () => {
    expect(pointsOf(sessions, heaviest).map(({ value, workoutId }) => [workoutId, value])).toEqual([
      ["w1", 60_000],
      ["w9", 70_000],
      ["w12", 70_000],
    ]);
  });

  it("mark the record where it was first reached, and never a first time or an average", () => {
    const points = pointsOf(sessions, heaviest);
    expect(recordPoint(points, heaviest)?.workoutId).toBe("w9");
    expect(recordPoint(points.slice(0, 1), heaviest)).toBeNull();
    expect(bestPoint(points.slice(0, 1), heaviest)?.workoutId).toBe("w1");
    expect(recordPoint([], heaviest)).toBeNull();

    const runs = sessionsOf(workout(1, RUN, run(5, 30)), workout(2, RUN, run(5, 25)));
    const best = labelled("Best average pace", "distance_duration", RUN, runs);
    const average = labelled("Average pace", "distance_duration", RUN, runs);
    expect(recordPoint(pointsOf(runs, best), best)?.workoutId).toBe("w2");
    expect(recordPoint(pointsOf(runs, average), average)).toBeNull();
  });
});

describe("notes under the figures", () => {
  it("say what was left out, what is an estimate and how to get a top speed", () => {
    const lifts = sessionsOf(workout(1, SQUAT, lift(60, 5), { plates: 7, reps: 10 }));
    const liftStats = statsFor("weight_reps", SQUAT, lifts);
    expect(notesFor(liftStats, lifts, lifts)).toEqual([
      "Total weight lifted leaves out 1 set logged in plates, as its weight is not known.",
      "The 1-rep max is an estimate, worked out from your best set of 12 reps or fewer.",
    ]);
    expect(notesFor(liftStats, [], lifts)).toHaveLength(1);

    const slow = sessionsOf(workout(1, RUN, run(5, 30)));
    const fast = sessionsOf(workout(1, RUN, run(5, 30, 14_000)));
    expect(notesFor(statsFor("distance_duration", RUN, slow), slow, slow)).toEqual([expect.stringContaining("only give an average")]);
    expect(notesFor(statsFor("distance_duration", RUN, fast), [], fast)).toEqual([]);
  });
});

describe("the best shown in a list", () => {
  it("is a weight that was lifted, not an estimate", () => {
    expect(realBest(bestsOf(sessionsOf(workout(1, SQUAT, lift(90, 5)))), "weight_reps", METRIC)).toEqual({ measure: "weight", label: "Heaviest", text: "90 kg" });
    expect(realBest(bestsOf(sessionsOf(workout(1, SQUAT, { plates: 7, reps: 10 }))), "weight_reps", METRIC)?.text).toBe("7 plates");
    expect(realBest({}, "weight_reps", METRIC)).toBeNull();
  });
});

describe("the sentence about a line", () => {
  const trend = (label: string, metric: Metric, exerciseId: string, ...workouts: Saved<Workout>[]) => {
    const ever = sessionsOf(...workouts);
    const stat = labelled(label, metric, exerciseId, ever);
    return trendText(pointsOf(ever, stat), stat, METRIC)?.replaceAll("\u00a0", " ") ?? null;
  };

  it("says where it ends and how far that is from the start", () => {
    const text = trend("Heaviest weight", "weight_reps", SQUAT, workout(1, SQUAT, lift(60, 5)), workout(8, SQUAT, lift(90, 5)), workout(15, SQUAT, lift(80, 5)));
    expect(text).toMatch(/^Last time 80 kg, \+20 kg since .*\b1\b/);
  });

  it("calls a lower weight lower, and a lower pace faster", () => {
    expect(trend("Heaviest weight", "weight_reps", SQUAT, workout(1, SQUAT, lift(60, 5)), workout(8, SQUAT, lift(55, 5)))).toMatch(/, −5 kg since /);
    expect(trend("Average pace", "distance_duration", RUN, workout(1, RUN, run(5, 30)), workout(8, RUN, run(5, 25)))).toMatch(/1:00 .*faster since /);
  });

  it("says so when nothing changed, and nothing at all after one workout or about amounts", () => {
    expect(trend("Heaviest weight", "weight_reps", SQUAT, workout(1, SQUAT, lift(60, 5)), workout(8, SQUAT, lift(60, 5)))).toMatch(/^Last time 60 kg, the same as on /);
    expect(trend("Heaviest weight", "weight_reps", SQUAT, workout(1, SQUAT, lift(60, 5)))).toBeNull();
    expect(trend("Sets", "weight_reps", SQUAT, workout(1, SQUAT, lift(60, 5)), workout(8, SQUAT, lift(60, 5)))).toBeNull();
  });
});
