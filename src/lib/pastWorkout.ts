import type { Workout } from "@shared/schemas";
import { fromFields, toFields } from "./dates";
import { countDone, finishWorkout } from "./training";

/** What can be changed about a workout besides its sets, as typed into a form. */
export interface WorkoutDetails {
  name: string;
  date: string;
  time: string;
  minutes: string;
  notes: string;
}
export type DetailProblems = Partial<Record<keyof WorkoutDetails, string>>;

const MINUTE_MS = 60_000;
/** A day, as a guard against typing slips. */
const MAX_MINUTES = 1_440;
const DEFAULT_MINUTES = 60;
const DEFAULT_HOUR = 18;

const minutesOf = ({ startedAt, finishedAt }: Pick<Workout, "startedAt" | "finishedAt">) => Math.max(1, Math.round(((finishedAt ?? startedAt) - startedAt) / MINUTE_MS));

export const detailsOf = (workout: Workout): WorkoutDetails => ({
  name: workout.name,
  ...toFields(workout.startedAt),
  minutes: String(minutesOf(workout)),
  notes: workout.notes,
});

/** For a workout that was forgotten: most often yesterday's, at the usual time of day. */
export function suggestedDetails(latest: Workout | undefined, now: number): WorkoutDetails {
  const start = new Date(now);
  const usual = latest && new Date(latest.startedAt);
  start.setDate(start.getDate() - 1);
  start.setHours(usual?.getHours() ?? DEFAULT_HOUR, usual?.getMinutes() ?? 0, 0, 0);
  return { name: "", ...toFields(start.getTime()), minutes: String(latest ? minutesOf(latest) : DEFAULT_MINUTES), notes: "" };
}

/** What is wrong, by field. Empty when everything is fine. */
export function problemsIn({ name, date, time, minutes }: WorkoutDetails, now: number): DetailProblems {
  const problems: DetailProblems = {};
  if (!name.trim()) problems.name = "Give it a name";
  if (!date) problems.date = "Choose a date";
  if (!time) problems.time = "Choose a time";
  const startedAt = fromFields(date, time);
  if (startedAt !== null && startedAt > now) problems[date > toFields(now).date ? "date" : "time"] = "This is still to come";
  const length = Number(minutes);
  if (!Number.isInteger(length) || length < 1) problems.minutes = "Enter whole minutes";
  else if (length > MAX_MINUTES) problems.minutes = "A day at most";
  return problems;
}

/** Applies details without problems. What was left as it was keeps its seconds, which the fields do not show. */
export function withDetails(workout: Workout, details: WorkoutDetails): Workout {
  const before = detailsOf(workout);
  const isSameStart = before.date === details.date && before.time === details.time;
  const startedAt = isSameStart ? workout.startedAt : (fromFields(details.date, details.time) ?? workout.startedAt);
  const lengthMs = before.minutes === details.minutes ? (workout.finishedAt ?? workout.startedAt) - workout.startedAt : Number(details.minutes) * MINUTE_MS;
  return { ...workout, name: details.name.trim(), notes: details.notes.trim(), startedAt, finishedAt: startedAt + lengthMs };
}

/** The sets that were added but never logged. */
export const countPlanned = (workout: Workout) => workout.entries.reduce((count, entry) => count + entry.sets.filter((set) => set.doneAt === null).length, 0);

/** A corrected workout without the sets that were never logged. Null when it has no other ones. */
export const tidied = (workout: Workout): Workout | null => finishWorkout(workout, workout.finishedAt ?? workout.startedAt);

/** An empty one is left alone: the person is asked about it. */
export const needsTidying = (workout: Workout) => countPlanned(workout) > 0 && countDone(workout) > 0;
