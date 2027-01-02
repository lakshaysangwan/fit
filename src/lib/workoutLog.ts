import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Workout, WorkoutSet } from "@shared/schemas";
import { chosenSet, clearDrafts, draftFor, dropDraft, editDraft, setRemoved, setRestored, useDrafts, withDrafts, type Draft } from "./drafts";
import {
  addEntries,
  addRoutine,
  addSet,
  dropPlanned,
  isSameTarget,
  lastLogged,
  logSet,
  mapEntry,
  moveEntry,
  nextTarget,
  removeEntry,
  removeSet,
  replaceEntry,
  restore,
  setAt,
  shiftTarget,
  skipEntry,
  unlogSet,
  whatIsAt,
  type Target,
} from "./editing";
import { bestsBefore, newRecord, recordsSoFar, type Best } from "./liveRecords";
import { isDistance, nameOfSet, sentence, tidySet } from "./logText";
import type { RunMode } from "./parts";
import { buzz } from "./platform";
import { chooseRunMode, offeredRun, runModeOf, useRunModes, withNextPart, withOfferedRuns } from "./runMode";
import { unlockSound } from "./sound";
import { useStore } from "./store";
import { lastSession, type Saved } from "./training";

/** Long enough to swallow a double tap. The button says "logged" for this time, so nobody waits for nothing. */
const PAUSE_AFTER_LOG_MS = 600;
const SHOW_RECORD_MS = 4_000;
const LOG_BUZZ_MS = 20;

/** Shows something for a moment. Showing something new starts the time again. */
function useBriefly<T>(ms: number): [T | null, (value: T) => void] {
  const [value, setValue] = useState<T | null>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const show = (next: T) => {
    window.clearTimeout(timer.current);
    setValue(next);
    timer.current = window.setTimeout(() => setValue(null), ms);
  };
  return [value, show];
}

/** Read when a button is tapped, never while drawing. */
const clock = () => Date.now();

type Change = (workout: Workout) => Workout;

/** The workout with each change in place at once, without waiting for the database to report it back. */
function useInstantChanges(stored: Saved<Workout>): { workout: Saved<Workout>; update(change: Change): void } {
  const { change } = useStore();
  const [ahead, setAhead] = useState<{ of: Saved<Workout>; workout: Saved<Workout> } | null>(null);
  const workout = ahead?.of === stored ? ahead.workout : stored;
  const update = (apply: Change) => {
    setAhead({ of: stored, workout: { ...apply(workout), id: stored.id } });
    void change("workout", stored.id, (current) => current && apply(current));
  };
  return { workout, update };
}

/** Everything done before this workout, and the bests in it for the exercises of this workout. */
function useHistoryBefore({ id, startedAt, entries }: Saved<Workout>) {
  const { finished, exerciseOf } = useStore();
  const exerciseIds = JSON.stringify(entries.map((entry) => entry.exerciseId));
  return useMemo(() => {
    const earlier = finished.filter((w) => w.id !== id && w.startedAt < startedAt);
    const bests = new Map((JSON.parse(exerciseIds) as string[]).map((exerciseId) => [exerciseId, bestsBefore(earlier, exerciseId, exerciseOf(exerciseId).metric)]));
    return { lastTime: (exerciseId: string) => lastSession(earlier, exerciseId), bestsOf: (exerciseId: string): Best[] => bests.get(exerciseId) ?? [] };
  }, [finished, exerciseOf, id, startedAt, exerciseIds]);
}

export interface News {
  exercise: string;
  record: Best;
}

/**
 * Everything the workout screen does, on top of the stored workout: which set is being filled in, the numbers that are
 * not logged yet, and what to offer next.
 */
export function useWorkoutLog(stored: Saved<Workout>) {
  const { exerciseOf } = useStore();
  const { workout, update } = useInstantChanges(stored);
  const { lastTime, bestsOf } = useHistoryBefore(workout);
  const drafts = useDrafts();
  const modes = useRunModes();
  const chosen = chosenSet.use();
  const [returnTo, setReturnTo] = useState<Target | null>(null);
  const [justLogged, showLogged] = useBriefly<string>(PAUSE_AFTER_LOG_MS);
  const [news, showNews] = useBriefly<News>(SHOW_RECORD_MS);

  const isLive = workout.finishedAt === null;
  const metricOf = useCallback((id: string) => exerciseOf(id).metric, [exerciseOf]);
  const shown = withDrafts(withOfferedRuns(workout, modes, metricOf), drafts);
  const isHere = chosen !== null && shown.entries.some((entry) => entry.id === chosen.entryId);
  const target = setAt(shown, chosen) ? chosen : nextTarget(shown, isHere ? chosen : lastLogged(shown));
  const entry = shown.entries.find((e) => e.id === target?.entryId);
  const saved = setAt(shown, target);
  const mode: RunMode = entry ? runModeOf(entry, modes) : "whole";

  const tellRecord = (before: Workout, after: Workout, entryId: string) => {
    const exerciseId = before.entries.find((e) => e.id === entryId)!.exerciseId;
    const held = (at: Workout) => recordsSoFar(at, exerciseId, metricOf(exerciseId), bestsOf(exerciseId), isRunOngoing(at, entryId));
    const record = newRecord(held(before), held(after));
    if (record) showNews({ exercise: exerciseOf(exerciseId).name, record });
  };

  const log = (values: WorkoutSet) => {
    if (!target || !entry || !saved || justLogged) return;
    const exercise = exerciseOf(entry.exerciseId);
    const isCorrection = saved.doneAt !== null;
    const now = clock();
    const apply: Change = (current) => {
      const offered = mapEntry(current, target.entryId, (e) => (isDistance(exercise) ? offeredRun(e, mode) : e));
      const logged = logSet(offered, target, tidySet(values, exercise), now);
      return isDistance(exercise) && !isCorrection ? withNextPart(logged, target.entryId, mode, lastTime(entry.exerciseId)?.sets ?? []) : logged;
    };
    const next = apply(workout);
    buzz(LOG_BUZZ_MS);
    if (isLive) unlockSound();
    showLogged(`${sentence(nameOfSet(exercise, target.index, entry.sets.length, mode))} ${isCorrection ? "saved" : "logged"}`);
    update(apply);
    dropDraft(target);
    chosenSet.set(isCorrection ? returnTo : nextTarget(next, target));
    if (isLive) tellRecord(workout, next, target.entryId);
  };

  return {
    shown,
    isLive,
    target,
    entry,
    /** The selected set, with the numbers that were typed but not saved yet. */
    values: target && saved ? { ...saved, ...draftFor(drafts, target) } : undefined,
    mode,
    justLogged,
    news,
    lastTime,
    bestsOf,
    modeOf: (e: Workout["entries"][number]) => runModeOf(e, modes),

    select(next: Target) {
      // Correcting an earlier set is a detour. Afterwards it goes on where it was left.
      if (setAt(shown, next)?.doneAt && !saved?.doneAt) setReturnTo(target);
      chosenSet.set(next);
    },
    edit: (part: Draft) => target && editDraft(target, part),
    setMode(next: RunMode) {
      if (!target) return;
      chooseRunMode(target.entryId, next);
      dropDraft(target);
    },
    /** The same run in another place. Once a part is done the place is part of what was logged. */
    moveRun(exerciseId: string, sets: WorkoutSet[]) {
      if (!target) return;
      update((current) => mapEntry(current, target.entryId, (e) => (e.sets.some((set) => set.doneAt !== null) ? e : { ...e, exerciseId, sets })));
      chosenSet.set({ entryId: target.entryId, index: 0 });
    },
    log,
    unlog() {
      if (target) update((current) => unlogSet(current, target));
    },
    endRun(entryId: string) {
      const next = dropPlanned(workout, entryId);
      update((current) => dropPlanned(current, entryId));
      chosenSet.set(nextTarget(next, target));
      if (isLive) tellRecord(workout, next, entryId);
    },
    addSet(entryId: string) {
      const sets = workout.entries.find((e) => e.id === entryId)?.sets ?? [];
      update((current) => addSet(current, entryId));
      chosenSet.set({ entryId, index: sets.length });
    },
    /** Takes the selected set out. Gives back what undoes it. */
    removeSelected(): () => void {
      const removed = target && whatIsAt(workout, target.entryId, target.index);
      if (!target || !removed) return () => undefined;
      update((current) => removeSet(current, target));
      setRemoved(target);
      if (saved?.doneAt) chosenSet.set(shiftTarget(isSameTarget(returnTo, target) ? null : returnTo, target, -1));
      return () => {
        setRestored(target);
        chosenSet.set(shiftTarget(chosenSet.get(), { ...target, index: target.index }, 1));
        update((current) => restore(current, removed));
      };
    },
    removeExercise(entryId: string): () => void {
      const removed = whatIsAt(workout, entryId);
      update((current) => removeEntry(current, entryId));
      return () => removed && update((current) => restore(current, removed));
    },
    skip(entryId: string) {
      update((current) => skipEntry(current, entryId, true));
      if (target?.entryId === entryId) chosenSet.set(nextTarget(skipEntry(workout, entryId, true), target));
    },
    unskip(entryId: string) {
      const next = skipEntry(workout, entryId, false);
      update((current) => skipEntry(current, entryId, false));
      const index = next.entries.find((e) => e.id === entryId)?.sets.findIndex((set) => set.doneAt === null) ?? 0;
      chosenSet.set({ entryId, index });
    },
    move: (entryId: string, by: -1 | 1) => update((current) => moveEntry(current, entryId, by)),
    add: (entries: Workout["entries"]) => update((current) => addEntries(current, entries)),
    addRoutine: (routine: { id: string; name: string }, entries: Workout["entries"]) => update((current) => addRoutine(current, routine, entries)),
    replace(entryId: string, replacement: Workout["entries"][number]) {
      update((current) => replaceEntry(current, entryId, replacement));
      if (target?.entryId === entryId) chosenSet.set({ entryId: replacement.id, index: 0 });
    },
  };
}

export type WorkoutLog = ReturnType<typeof useWorkoutLog>;

/** A run is not over while a part is still waiting to be filled in. */
const isRunOngoing = (workout: Workout, entryId: string) => workout.entries.some((entry) => entry.id === entryId && entry.sets.some((set) => set.doneAt === null));

/** Forgets what belonged to a workout that is finished or cancelled. */
export function forgetWorkout(): void {
  clearDrafts();
  chosenSet.set(null);
}
