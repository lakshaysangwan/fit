import { useEffect, useRef, useState } from "react";
import type { Metric, Workout } from "@shared/schemas";
import { native } from "@/lib/native";
import { nextTarget } from "./editing";
import { buzz } from "./platform";
import { remembered } from "./remembered";
import { chime } from "./sound";
import { useStore } from "./store";

/** What one tap on the longer-rest button adds. */
export const MORE_REST_S = 30;
/** How long "rest is over" stays on screen. */
export const LINGER_S = 20;
const REFRESH_MS = 250;
const REST_OVER_BUZZ = [120, 80, 120];

export interface Rest {
  /** When the set before it was logged. */
  since: number;
  /** Whole seconds to go; 0 once it is over. */
  leftS: number;
  /** The whole rest, including time that was added. */
  totalS: number;
  /** True for a short while after the countdown ends. */
  isOver: boolean;
}

/** What was done to the rest after one set. `since` is when that set was logged, so a new set starts afresh. */
export interface RestChange {
  since: number;
  extraS: number;
  isSkipped: boolean;
}

const changed = remembered<RestChange | null>("fit.rest", null);

/** Changes made to the rest after an earlier set do not count for this one. */
const changeFor = (since: number, change: RestChange | null): RestChange => (change?.since === since ? change : { since, extraS: 0, isSkipped: false });

/**
 * When the rest began: at the last logged set. Null when there is nothing to rest for, which is after a run or the like
 * and once every set is done.
 */
export function restingSince(workout: Workout, metricOf: (exerciseId: string) => Metric): number | null {
  const done = workout.entries.flatMap(({ exerciseId, sets }) => sets.map(({ doneAt }) => ({ exerciseId, doneAt: doneAt ?? 0 })));
  const last = done.reduce((latest, set) => (set.doneAt > latest.doneAt ? set : latest), { exerciseId: "", doneAt: 0 });
  if (last.doneAt === 0 || metricOf(last.exerciseId) === "distance_duration" || !nextTarget(workout, null)) return null;
  return last.doneAt;
}

/** The moment the rest is over, in milliseconds. Null when there is none, or it was skipped. */
export function restEndsAt(since: number | null, restS: number, change: RestChange | null): number | null {
  if (since === null || restS === 0) return null;
  const { extraS, isSkipped } = changeFor(since, change);
  return isSkipped ? null : since + (restS + extraS) * 1_000;
}

/** When there is nothing left to show, in milliseconds. */
const goneAt = (since: number | null, restS: number, change: RestChange | null) =>
  since === null || restS === 0 ? 0 : since + (restS + changeFor(since, change).extraS + LINGER_S) * 1_000;

/** Worked out from the clock rather than counted, so it is still right after the phone was locked or the app was closed. */
export function restAt(since: number | null, restS: number, change: RestChange | null, now: number): Rest | null {
  if (since === null || now >= goneAt(since, restS, change)) return null;
  const { extraS, isSkipped } = changeFor(since, change);
  if (isSkipped) return null;
  const totalS = restS + extraS;
  const leftS = Math.max(0, Math.ceil((since + totalS * 1_000 - now) / 1_000));
  return { since, leftS, totalS, isOver: leftS === 0 };
}

/** The current time, refreshed until the given moment has passed. */
function useNowUntil(until: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (Date.now() > until) return;
    const stop = () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
    const tick = () => {
      setNow(Date.now());
      if (Date.now() > until) stop();
    };
    const timer = window.setInterval(tick, REFRESH_MS);
    // Phones pause timers in the background, so catch up at once on return.
    document.addEventListener("visibilitychange", tick);
    return stop;
  }, [until]);
  return now;
}

/** The rest whose end was already signalled. Shared, because several parts of the screen can show the same countdown. */
let signalledFor: number | null = null;

/** Buzzes and chimes once when a countdown that was on screen reaches zero. */
function useSignal(rest: Rest | null): void {
  const counting = useRef<number | null>(null);
  const since = rest?.since ?? null;
  const isOver = rest?.isOver ?? false;
  const totalS = rest?.totalS ?? 0;
  useEffect(() => {
    if (isOver && counting.current === since && signalledFor !== since) {
      signalledFor = since;
      // The phone's own alert has already said so.
      if (since !== null && native?.isRestAlerted(since + totalS * 1_000)) return;
      buzz(REST_OVER_BUZZ);
      void chime();
    }
    counting.current = isOver ? null : since;
  }, [isOver, since, totalS]);
}

/** The rest after the last set of the workout in progress, for any screen that shows it. Null when there is none. */
export function useRest(): Rest | null {
  const { active, settings, exerciseOf } = useStore();
  const change = changed.use();
  const since = active && restingSince(active, (id) => exerciseOf(id).metric);
  const now = useNowUntil(goneAt(since, settings.restS, change));
  // The clock may have stood still since the last rest, but it is never earlier than the set that was just logged.
  const rest = restAt(since, settings.restS, change, Math.max(now, since ?? 0));
  useSignal(rest);
  return rest;
}

/** In the Android app, tells the phone when the rest ends, so it can ring while the app is out of sight. */
export function useRestAlert(): void {
  const { active, settings, exerciseOf } = useStore();
  const change = changed.use();
  const endsAt = restEndsAt(active && restingSince(active, (id) => exerciseOf(id).metric), settings.restS, change);
  useEffect(() => native?.setRestEnd(endsAt), [endsAt]);
  useEffect(() => () => native?.setRestEnd(null), []);
}

const update = ({ since }: Rest, next: (before: RestChange) => RestChange) => changed.set(next(changeFor(since, changed.get())));

export const addRest = (rest: Rest) => update(rest, (before) => ({ ...before, extraS: before.extraS + MORE_REST_S }));
export const skipRest = (rest: Rest) => update(rest, (before) => ({ ...before, isSkipped: true }));
