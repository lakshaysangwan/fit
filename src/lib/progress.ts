import { useMemo } from "react";
import type { Exercise, Workout } from "@shared/schemas";
import { useNow } from "./hooks";
import { hasEarlier, periodOf, rangeBefore, rangeLabel, startOfDay, stepPeriod, type Period, type PeriodChoice, type PeriodKind, type Range } from "./periods";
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

/** `first` is what this screen shows until someone picks a period, here or on another one. */
export function usePeriod(first: PeriodKind): ChosenPeriod {
  const { firstAt } = useTraining();
  const picked = chosen.use();
  // Periods are made of whole days, so the answer only changes at midnight.
  const today = startOfDay(useNow(MINUTE_MS));
  return useMemo(() => {
    const period = periodOf(picked ?? { kind: first, on: null }, today, firstAt);
    const range = rangeBefore(period, today);
    return {
      period,
      before: range && { range, label: rangeLabel(range, period) },
      canGoBack: hasEarlier(period, firstAt),
      // From a month in the past to weeks: one of that month, not this week.
      choose: (kind) => chosen.set({ kind, on: period.isCurrent ? null : period.from }),
      step: (by) => chosen.set(stepPeriod(period, by, today)),
      show: (at) => chosen.set({ kind: period.kind, on: at }),
    };
  }, [picked, first, today, firstAt]);
}
