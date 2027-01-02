import type { Plan } from "@shared/plan";
import type { Routine } from "@shared/schemas";
import { newId } from "./editing";
import type { Saved } from "./training";

export interface RoutineTemplate {
  name: string;
  /** What it is for, in words that someone new to training knows. */
  trains: string;
  items: [exerciseId: string, sets: number][];
}

/** A ready-made week. */
export interface WeekTemplate {
  name: string;
  about: string;
  routines: RoutineTemplate[];
  /** The names of the routines on each day, Monday first. An empty day is a rest day. */
  days: string[][];
}

const BENCH = "Barbell_Bench_Press_-_Medium_Grip";
export const RUN_OUTDOORS = "Running_Outdoor";
export const RUN_TREADMILL = "Running_Treadmill";
const RUN = RUN_OUTDOORS;
/** The two places for the same plain run. */
export const RUN_PLACES = [
  { exerciseId: RUN_OUTDOORS, label: "Outdoor" },
  { exerciseId: RUN_TREADMILL, label: "Treadmill" },
] as const;
export const isPlainRun = (exerciseId: string) => RUN_PLACES.some((place) => place.exerciseId === exerciseId);

const PUSH: RoutineTemplate = {
  name: "Push",
  trains: "Chest, shoulders and triceps",
  items: [[BENCH, 3], ["Dumbbell_Shoulder_Press", 3], ["Incline_Dumbbell_Press", 3], ["Side_Lateral_Raise", 3], ["Triceps_Pushdown", 3]],
};
const PULL: RoutineTemplate = {
  name: "Pull",
  trains: "Back and biceps",
  items: [["Wide-Grip_Lat_Pulldown", 3], ["Seated_Cable_Rows", 3], ["Face_Pull", 3], ["Dumbbell_Bicep_Curl", 3], ["Hammer_Curls", 3]],
};
const LEGS: RoutineTemplate = {
  name: "Legs",
  trains: "Thighs, glutes and calves",
  items: [["Barbell_Squat", 3], ["Romanian_Deadlift", 3], ["Leg_Press", 3], ["Lying_Leg_Curls", 3], ["Standing_Calf_Raises", 3]],
};

/** Squats and deadlifts both tire the lower back, so with up to 3 of these a week the deadlifts get fewer sets. */
const FULL_BODY: RoutineTemplate = {
  name: "Full body",
  trains: "Legs, chest, back, shoulders and core",
  items: [["Barbell_Squat", 3], [BENCH, 3], ["Seated_Cable_Rows", 3], ["Romanian_Deadlift", 2], ["Dumbbell_Shoulder_Press", 2], ["Plank", 3]],
};
const UPPER: RoutineTemplate = {
  name: "Upper",
  trains: "Chest, back, shoulders and arms",
  items: [[BENCH, 3], ["Seated_Cable_Rows", 3], ["Dumbbell_Shoulder_Press", 3], ["Wide-Grip_Lat_Pulldown", 3], ["Dumbbell_Bicep_Curl", 2], ["Triceps_Pushdown", 2]],
};
const LOWER: RoutineTemplate = {
  name: "Lower",
  trains: "Thighs, glutes, calves and core",
  items: [["Barbell_Squat", 3], ["Romanian_Deadlift", 3], ["Leg_Press", 3], ["Lying_Leg_Curls", 2], ["Standing_Calf_Raises", 3], ["Plank", 3]],
};
const EASY_RUN: RoutineTemplate = { name: "Easy run", trains: "A relaxed run at a pace where you can talk", items: [[RUN, 1]] };
/** The single run at the start is the warm-up. */
const INTERVALS: RoutineTemplate = { name: "Intervals", trains: "Short fast runs with rests in between", items: [[RUN, 1], ["Sprints", 6]] };
const LONG_RUN: RoutineTemplate = { name: "Long run", trains: "The longest run of the week, at an easy pace", items: [[RUN, 1]] };
const HOME: RoutineTemplate = {
  name: "Home workout",
  trains: "Legs, chest, back and core",
  items: [["Bodyweight_Squat", 3], ["Pushups", 3], ["Single_Leg_Glute_Bridge", 3], ["Bodyweight_Walking_Lunge", 2], ["Superman", 3], ["Plank", 3]],
};

/** Ready-made weeks. Sunday is always free, so there is a spare day for a missed session. */
export const WEEK_TEMPLATES: WeekTemplate[] = [
  {
    name: "Push, Pull, Legs (3 days)",
    about: "Suits you if you like one clear focus per session and can train 3 days a week.",
    routines: [PUSH, PULL, LEGS],
    days: [["Push"], [], ["Pull"], [], ["Legs"], [], []],
  },
  {
    name: "Push, Pull, Legs (6 days)",
    about: "Suits experienced lifters who enjoy training 6 days a week.",
    routines: [PUSH, PULL, LEGS],
    days: [["Push"], ["Pull"], ["Legs"], ["Push"], ["Pull"], ["Legs"], []],
  },
  {
    name: "Upper and Lower",
    about: "Suits you if you know the basic lifts and can train 4 days a week.",
    routines: [UPPER, LOWER],
    days: [["Upper"], ["Lower"], [], ["Upper"], ["Lower"], [], []],
  },
  {
    name: "Full body",
    about: "Suits beginners and busy people who want to train everything on 3 days a week.",
    routines: [FULL_BODY],
    days: [["Full body"], [], ["Full body"], [], ["Full body"], [], []],
  },
  {
    name: "Weights and running",
    about: "Suits you if you want to get stronger and run further, with 2 days of weights and 2 runs on 4 days a week.",
    routines: [FULL_BODY, EASY_RUN, LONG_RUN],
    // Friday is free so the legs are fresh for the long run.
    days: [["Full body"], ["Easy run"], [], ["Full body"], [], ["Long run"], []],
  },
  {
    name: "Running only",
    about: "Suits runners who want to get faster and go further on 3 days a week.",
    routines: [EASY_RUN, INTERVALS, LONG_RUN],
    days: [[], ["Easy run"], [], ["Intervals"], [], ["Long run"], []],
  },
  {
    name: "At home, no equipment",
    about: "Suits you if you train at home with only a bit of floor, on 3 days a week.",
    routines: [HOME],
    days: [["Home workout"], [], ["Home workout"], [], ["Home workout"], [], []],
  },
];

/* ---------- Choosing one ---------- */

/** The first question asked. It leaves at most three weeks to choose from. */
export const GOALS = [
  { id: "weights", name: "Weights", about: "3, 4 or 6 days a week" },
  { id: "running", name: "Running", about: "3 runs a week" },
  { id: "both", name: "Weights and running", about: "2 lifts and 2 runs a week" },
  { id: "home", name: "Train at home", about: "3 days, no equipment" },
] as const;
export type Goal = (typeof GOALS)[number]["id"];

export interface WeekChoice {
  id: string;
  goal: Goal;
  name: string;
  /** Who should pick it, in a few words. */
  suits: string;
  /** How long a session takes, roughly: about three minutes for a set of weights with its rest. */
  time: string;
  place: string;
  /** The same idea for a different number of days. Usually just one. */
  weeks: WeekTemplate[];
}

const weeksNamed = (...names: string[]) => WEEK_TEMPLATES.filter((t) => names.includes(t.name));

/** Within a goal, the easiest to start with comes first. */
export const WEEK_CHOICES: WeekChoice[] = [
  { id: "full-body", goal: "weights", name: "Full body", suits: "Good for beginners", time: "about 50 min", place: "Gym", weeks: weeksNamed("Full body") },
  { id: "upper-lower", goal: "weights", name: "Upper and Lower", suits: "When you know the basic lifts", time: "about 50 min", place: "Gym", weeks: weeksNamed("Upper and Lower") },
  { id: "push-pull-legs", goal: "weights", name: "Push, Pull, Legs", suits: "One clear focus per workout", time: "about 45 min", place: "Gym", weeks: weeksNamed("Push, Pull, Legs (3 days)", "Push, Pull, Legs (6 days)") },
  { id: "running", goal: "running", name: "Running only", suits: "To run faster and further", time: "30 to 60 min", place: "Outdoors or treadmill", weeks: weeksNamed("Running only") },
  { id: "weights-and-running", goal: "both", name: "Weights and running", suits: "To get stronger and run further", time: "30 to 60 min", place: "Gym and outdoors", weeks: weeksNamed("Weights and running") },
  { id: "home", goal: "home", name: "At home, no equipment", suits: "No equipment needed", time: "about 30 min", place: "Any floor", weeks: weeksNamed("At home, no equipment") },
];

/** The same routine with its runs on a treadmill. */
export const onTreadmill = (routine: RoutineTemplate): RoutineTemplate => ({
  ...routine,
  items: routine.items.map(([exerciseId, sets]) => [exerciseId === RUN ? RUN_TREADMILL : exerciseId, sets]),
});
export const hasRuns = ({ routines }: WeekTemplate) => routines.some(({ items }) => items.some(([exerciseId]) => exerciseId === RUN));

export const trainingDays = (days: readonly unknown[][]) => days.filter((day) => day.length > 0).length;

/* ---------- Using one ---------- */

/** Single routines to pick from when someone builds a week of their own. */
export const READY_ROUTINES: RoutineTemplate[] = [FULL_BODY, PUSH, PULL, LEGS, UPPER, LOWER, EASY_RUN, INTERVALS, LONG_RUN, HOME];

export const routineFrom = ({ name, items }: RoutineTemplate, sort: number): Saved<Routine> => ({
  id: newId(),
  name,
  sort,
  items: items.map(([exerciseId, sets]) => ({ id: newId(), exerciseId, sets })),
});

const isNamed = (name: string) => (routine: Routine) => routine.name.trim().toLowerCase() === name.toLowerCase();
/** The person's own routine of that name, with whatever they changed in it. An empty one is no use in a week. */
export const ownVersion = (name: string, own: Saved<Routine>[]) => own.find((r) => r.items.length > 0 && isNamed(name)(r));

/**
 * The plan for a ready-made week, and the routines it still needs. A routine the person already has under the same name
 * is used as it is, so choosing another week never replaces their work or leaves them with two of everything.
 */
export function weekFrom(template: WeekTemplate, firstSort: number, own: Saved<Routine>[] = []): { routines: Saved<Routine>[]; plan: Plan } {
  const routines = template.routines.filter(({ name }) => !ownVersion(name, own)).map((routine, i) => routineFrom(routine, firstSort + i));
  const idsOf = (names: string[]) => names.flatMap((name) => (ownVersion(name, own) ?? routines.find(isNamed(name)))?.id ?? []);
  return { routines, plan: { days: template.days.map(idsOf) } };
}
