import { useMemo } from "react";
import type { Exercise, Workout } from "@shared/schemas";
import { useNow } from "./hooks";
import { hasEarlier, isIn, periodOf, rangeBefore, rangeLabel, startOfDay, stepPeriod, type Period, type PeriodChoice, type PeriodKind, type Range } from "./periods";
import { remembered } from "./remembered";
import { useStore } from "./store";
import { byExercise, recordsByWorkout, sessionsFrom, type RecordSet, type Session } from "./totals";
import type { Saved } from "./training";

/* ---------- Everything ever done, worked out once ---------- */

export interface Training {
  /** Newest first. */
  sessions: Session[];
  /** The exercise done last comes first. */
  byExercise: Map<string, Session[]>;
  /** What each workout beat at the time, by workout id. */
  records: Map<string, RecordSet[]>;
  /** When the first workout was. */
  firstAt: number | null;
}

type ExerciseOf = (id: string) => Exercise;

function work(finished: Saved<Workout>[], exerciseOf: ExerciseOf): Training {
  const sessions = sessionsFrom(finished, exerciseOf);
  return { sessions, byExercise: byExercise(sessions), records: recordsByWorkout(sessions), firstAt: finished.at(-1)?.startedAt ?? null };
}

const isSameList = <T>(a: T[], b: T[]) => a.length === b.length && a.every((item, i) => item === b[i]);

/**
 * The last answer. Two years of workouts take a moment to go through, several parts of a screen ask for the same, and the
 * store hands out a new list with the same workouts in it whenever it syncs.
 */
let last: { finished: Saved<Workout>[]; exerciseOf: ExerciseOf; training: Training } | null = null;

export function trainingOf(finished: Saved<Workout>[], exerciseOf: ExerciseOf): Training {
  if (last?.exerciseOf !== exerciseOf || !isSameList(last.finished, finished)) last = { finished, exerciseOf, training: work(finished, exerciseOf) };
  return last.training;
}

export function useTraining(): Training {
  const { finished, exerciseOf } = useStore();
  return trainingOf(finished, exerciseOf);
}

/* ---------- The period all progress screens share ---------- */

/** Null until someone picks one. Kept outside the screens, so going from one to another and back never changes it. */
const chosen = remembered<PeriodChoice | null>("fit.period", null);

export interface ChosenPeriod {
  period: Period;
  /** What to compare it with. Null for all time. */
  before: { range: Range; label: string } | null;
  canGoBack: boolean;
  choose(kind: PeriodKind): void;
  step(by: -1 | 1): void;
  /** Goes to the week, month or year that holds this moment. */
  show(at: number): void;
}

const MINUTE_MS = 60_000;

/** The choice for the period that holds this moment. Today's own period is kept as such, so that it follows the calendar. */
const choiceAt = (kind: PeriodKind, at: number, today: number): PeriodChoice => ({ kind, on: periodOf({ kind, on: at }, today, null).isCurrent ? null : at });

/** What to show before anyone picks: the latest period with a workout in it, as the 2nd of a month would else look empty. */
export const firstChoice = (kind: PeriodKind, latestAt: number | null, today: number): PeriodChoice => (latestAt === null ? { kind, on: null } : choiceAt(kind, latestAt, today));

/**
 * Going from one kind of period to another: to the part with the latest workout when that is on screen, else to today or
 * to where the one on screen begins. So from all time it is the last month that was trained, and from June a week of June.
 */
export function otherKind(kind: PeriodKind, shown: Period, latestAt: number | null, today: number): PeriodChoice {
  if (latestAt !== null && isIn(shown, latestAt)) return choiceAt(kind, latestAt, today);
  return { kind, on: shown.isCurrent ? null : shown.from };
}

/** `first` is the kind this screen shows until someone picks a period, here or on another one. */
export function usePeriod(first: PeriodKind): ChosenPeriod {
  const { firstAt, sessions } = useTraining();
  const latestAt = sessions[0]?.at ?? null;
  const picked = chosen.use();
  // Periods are made of whole days, so the answer only changes at midnight.
  const today = startOfDay(useNow(MINUTE_MS));
  return useMemo(() => {
    const period = periodOf(picked ?? firstChoice(first, latestAt, today), today, firstAt);
    const range = rangeBefore(period, today);
    return {
      period,
      before: range && { range, label: rangeLabel(range, period) },
      canGoBack: hasEarlier(period, firstAt),
      choose: (kind) => chosen.set(otherKind(kind, period, latestAt, today)),
      step: (by) => chosen.set(stepPeriod(period, by, today)),
      show: (at) => chosen.set({ kind: period.kind, on: at }),
    };
  }, [picked, first, today, firstAt, latestAt]);
}
