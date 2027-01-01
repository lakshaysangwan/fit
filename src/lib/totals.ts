import type { Exercise, Metric, Workout, WorkoutSet } from "@shared/schemas";
import { isIn, type Range } from "./periods";
import { bests, effortsOf, MEASURES, setsOf, type Measure, type Saved } from "./training";

/* ---------- What counts as a run ---------- */

/** Every exercise of the library that is running, and the only place that says so. */
export const RUNNING = {
  outdoor: ["Running_Outdoor", "Trail_Running_Walking", "Sprints", "Hill_Sprints", "Shuttle_Runs"],
  treadmill: ["Running_Treadmill", "Jogging_Treadmill", "Assault_Runner"],
} as const satisfies Record<string, readonly string[]>;
export type RunningPlace = keyof typeof RUNNING;

const RUNNING_IDS = new Set<string>([...RUNNING.outdoor, ...RUNNING.treadmill]);
const WALKING_IDS = new Set(["Walking_Outdoor", "Walking_Treadmill"]);
const CYCLING_IDS = new Set(["Bicycling", "Bicycling_Stationary", "Recumbent_Bike", "Fan_Bike"]);

/** What people call one go at this exercise, or null when it has no word of its own. */
export function outingOf(exerciseId: string): "run" | "walk" | "ride" | null {
  if (RUNNING_IDS.has(exerciseId)) return "run";
  if (WALKING_IDS.has(exerciseId)) return "walk";
  return CYCLING_IDS.has(exerciseId) ? "ride" : null;
}

export const isRun = ({ exerciseId }: Pick<Session, "exerciseId">) => RUNNING_IDS.has(exerciseId);

/* ---------- Sessions: one exercise in one workout ---------- */

export interface Session {
  exerciseId: string;
  metric: Metric;
  at: number;
  workout: Saved<Workout>;
  /** How many times the exercise was done in this workout: two separate runs are two, one run in five parts is one. */
  times: number;
  sets: WorkoutSet[];
  efforts: WorkoutSet[];
}

const isLogged = (set: WorkoutSet) => set.doneAt !== null;

function sessionsIn(workout: Saved<Workout>, metricOf: (exerciseId: string) => Metric): Session[] {
  const logged = workout.entries.filter((entry) => entry.sets.some(isLogged));
  return [...new Set(logged.map((entry) => entry.exerciseId))].map((exerciseId) => {
    const metric = metricOf(exerciseId);
    return {
      exerciseId,
      metric,
      at: workout.startedAt,
      workout,
      times: logged.filter((entry) => entry.exerciseId === exerciseId).length,
      sets: setsOf([workout], exerciseId),
      efforts: effortsOf([workout], exerciseId, metric),
    };
  });
}

export const sessionsFrom = (workouts: Saved<Workout>[], exerciseOf: (id: string) => Exercise): Session[] =>
  workouts.flatMap((workout) => sessionsIn(workout, (id) => exerciseOf(id).metric));

export const within = (sessions: Session[], range: Range) => sessions.filter(({ at }) => isIn(range, at));

/** Keeps the order the sessions came in. */
export function byExercise(sessions: Session[]): Map<string, Session[]> {
  const groups = new Map<string, Session[]>();
  for (const session of sessions) {
    const group = groups.get(session.exerciseId);
    if (group) group.push(session);
    else groups.set(session.exerciseId, [session]);
  }
  return groups;
}

/* ---------- Adding up ---------- */

export interface Totals {
  workouts: number;
  /** Runs, walks or rides. */
  outings: number;
  sets: number;
  reps: number;
  /** Weight × reps. Body weight and the weight added to it are not part of this, as body weight is not known. */
  liftedG: number;
  /** Sets logged by plate count. Their weight is not known, so they are missing from `liftedG`. */
  setsInPlates: number;
  distanceM: number;
  /** Time spent on the exercises themselves, for holds and distances. */
  durationS: number;
  /** Time from the start of each workout to its end. */
  trainedS: number;
  /** Seconds per kilometre over everything that has both a distance and a time. Null when nothing has. */
  pace: number | null;
}

const sum = <T>(items: T[], of: (item: T) => number) => items.reduce((total, item) => total + of(item), 0);

const METRES_PER_KM = 1_000;
function averagePace(efforts: WorkoutSet[]): number | null {
  const timed = efforts.filter((effort) => effort.distanceM && effort.durationS);
  return timed.length ? sum(timed, (e) => e.durationS!) / (sum(timed, (e) => e.distanceM!) / METRES_PER_KM) : null;
}

export function totalsOf(sessions: Session[]): Totals {
  const workouts = [...new Map(sessions.map(({ workout }) => [workout.id, workout])).values()];
  const sets = sessions.flatMap((session) => session.sets);
  const lifts = sessions.filter(({ metric }) => metric === "weight_reps").flatMap((session) => session.sets);
  const distances = sessions.filter(({ metric }) => metric === "distance_duration");
  return {
    workouts: workouts.length,
    outings: sum(distances, ({ times }) => times),
    sets: sets.length,
    reps: sum(sets, (set) => set.reps ?? 0),
    liftedG: sum(lifts, (set) => (set.weightG ?? 0) * (set.reps ?? 0)),
    setsInPlates: lifts.filter((set) => set.weightG === null && set.plates !== null).length,
    distanceM: sum(sets, (set) => set.distanceM ?? 0),
    durationS: sum(sets, (set) => set.durationS ?? 0),
    trainedS: Math.round(sum(workouts, ({ startedAt, finishedAt }) => (finishedAt ?? startedAt) - startedAt) / 1_000),
    pace: averagePace(distances.flatMap((session) => session.efforts)),
  };
}

/** The same figure for each part of a period, for its bar chart. */
export const perRange = (sessions: Session[], ranges: Range[], of: (totals: Totals) => number) => ranges.map((range) => of(totalsOf(within(sessions, range))));

/** How much more or less than before. Null when there is nothing to compare with, which is not the same as zero. */
export const changeFrom = (before: number | null | undefined, now: number | null): number | null => (before && now ? now - before : null);

/* ---------- Bests and records ---------- */

export type Bests = Partial<Record<Measure, number>>;

/** The best of each measure. All sessions have to measure the same things, as those of one exercise do. */
export function bestsOf(sessions: Session[]): Bests {
  const [first] = sessions;
  if (!first) return {};
  return Object.fromEntries(bests(sessions.flatMap((s) => s.efforts), first.metric).map(({ measure, value }) => [measure, value]));
}

const isBetter = (measure: Measure, value: number, than: number) => (MEASURES[measure].lowerIsBetter ? value < than : value > than);

export interface RecordSet {
  exerciseId: string;
  measure: Measure;
  value: number;
}

/** A heavier weight also raises the estimate, and a longer run takes longer. Saying both would be noise. */
const FOLLOWS_FROM: Partial<Record<Measure, Measure>> = { oneRepMax: "weight", duration: "distance" };

/**
 * The records each workout set at the time, by workout id. Something has to be beaten, so a first time is never a
 * record. `sessions` must be newest first.
 */
export function recordsByWorkout(sessions: Session[]): Map<string, RecordSet[]> {
  const standing = new Map<string, Bests>();
  const records = new Map<string, RecordSet[]>();
  for (const session of sessions.toReversed()) {
    const before = standing.get(session.exerciseId) ?? {};
    const reached = Object.entries(bestsOf([session])) as [Measure, number][];
    const beaten = reached.filter(([measure, value]) => before[measure] !== undefined && isBetter(measure, value, before[measure]));
    const isNews = ([measure]: [Measure, number]) => !beaten.some(([other]) => other === FOLLOWS_FROM[measure]);
    const news = beaten.filter(isNews).map(([measure, value]) => ({ exerciseId: session.exerciseId, measure, value }));
    if (news.length) records.set(session.workout.id, [...(records.get(session.workout.id) ?? []), ...news]);

    const firstTimes = reached.filter(([measure]) => before[measure] === undefined);
    standing.set(session.exerciseId, { ...before, ...Object.fromEntries([...firstTimes, ...beaten]) });
  }
  return records;
}
