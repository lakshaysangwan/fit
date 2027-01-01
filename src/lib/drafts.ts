import type { Workout, WorkoutSet } from "@shared/schemas";
import type { Target } from "./editing";
import { remembered } from "./remembered";

/** Numbers that were typed for a set but not logged yet. */
export type Draft = Partial<WorkoutSet>;
type Drafts = Record<string, Draft>;

const drafts = remembered<Drafts>("fit.drafts", {});

const SEPARATOR = "/";
const keyOf = ({ entryId, index }: Target) => `${entryId}${SEPARATOR}${index}`;

export const useDrafts = drafts.use;
export const draftFor = (all: Drafts, target: Target): Draft => all[keyOf(target)] ?? {};

export const editDraft = (target: Target, part: Draft) => drafts.set({ ...drafts.get(), [keyOf(target)]: { ...draftFor(drafts.get(), target), ...part } });
export const replaceDraft = (target: Target, draft: Draft) => drafts.set({ ...drafts.get(), [keyOf(target)]: draft });
export const dropDraft = (target: Target) => drafts.set(without(drafts.get(), target));
export const clearDrafts = () => drafts.set({});

export function without(all: Drafts, target: Target): Drafts {
  const { [keyOf(target)]: _dropped, ...rest } = all;
  return rest;
}

/** Keeps every draft with its own set when the sets from `from` on move up (-1) or down (1) a place. */
export function shifted(all: Drafts, from: Target, by: -1 | 1): Drafts {
  return Object.fromEntries(
    Object.entries(all).map(([key, draft]) => {
      const [entryId, index] = key.split(SEPARATOR) as [string, string];
      const isAfter = entryId === from.entryId && Number(index) >= from.index;
      return [isAfter ? keyOf({ entryId, index: Number(index) + by }) : key, draft];
    }),
  );
}

export const setRemoved = (target: Target) => drafts.set(shifted(without(drafts.get(), target), target, -1));
export const setRestored = (target: Target) => drafts.set(shifted(drafts.get(), target, 1));

/** The workout as the person sees it. Sets that are done show what was saved, until a correction is saved too. */
export function withDrafts<T extends Workout>(workout: T, all: Drafts): T {
  if (!Object.keys(all).length) return workout;
  const entries = workout.entries.map((entry) => ({
    ...entry,
    sets: entry.sets.map((set, index) => (set.doneAt === null ? { ...set, ...draftFor(all, { entryId: entry.id, index }) } : set)),
  }));
  return { ...workout, entries };
}

/** The set that is open in the log panel. Kept here as well, so that leaving the page does not lose the place. */
export const chosenSet = remembered<Target | null>("fit.chosenSet", null);
