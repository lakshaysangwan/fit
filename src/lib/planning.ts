import { PLAN_ID, type Plan, type WeekOverride } from "@shared/plan";
import type { Routine } from "@shared/schemas";
import type { Saved } from "./training";
import { EMPTY_WEEK, readWeek, toDays, weekIdAt, withoutDeleted, type Days, type Place, type Session, type Week, type WeekSources } from "./week";

/**
 * Saving a week. Every change is worked out here as a list of records to write, together with the list that takes it
 * back, so one Undo covers the plan, this week's own version and any routines that came with it.
 */
interface Writes {
  routine: Routine;
  plan: Plan;
  week: WeekOverride;
}
/** One record to write. Null data deletes it. */
export type Edit = { [K in keyof Writes]: { kind: K; id: string; data: Writes[K] | null } }[keyof Writes];
export interface PlanChange {
  edits: Edit[];
  undo: Edit[];
}

const withoutId = <T extends object>({ id: _id, ...data }: Saved<T>) => data as unknown as T;
const isSameWeek = (a: Days, b: Days) => a.every((ids, day) => ids.join("\n") === b[day]?.join("\n"));

/* ---------- Writing ---------- */

/** What a record holds now, for taking a change back. */
function currentData({ plan, overrides, routines }: WeekSources, edit: Edit): Edit {
  if (edit.kind === "plan") return { ...edit, data: plan && { days: plan.days } };
  if (edit.kind === "week") {
    const week = overrides.find((o) => o.id === edit.id);
    return { ...edit, data: week ? { days: week.days } : null };
  }
  const routine = routines.find((r) => r.id === edit.id);
  return { ...edit, data: routine ? withoutId<Routine>(routine) : null };
}

const replace = <T extends object>(records: Saved<T>[], id: string, data: T | null): Saved<T>[] => [
  ...records.filter((r) => r.id !== id),
  ...(data ? [{ ...data, id }] : []),
];

/** What the screens would read once these records are written. */
export function applyEdits<T extends WeekSources>(sources: T, edits: Edit[]): T {
  return edits.reduce((now, edit) => {
    if (edit.kind === "plan") return { ...now, plan: edit.data };
    if (edit.kind === "week") return { ...now, overrides: replace(now.overrides, edit.id, edit.data) };
    return { ...now, routines: replace(now.routines, edit.id, edit.data) };
  }, sources);
}

/** Saves the days of this week, and those of every week too when given. This week has a record of its own only while it differs. */
function save(sources: WeekSources, now: number, { thisWeek, everyWeek }: { thisWeek: Days; everyWeek?: Days }, routines: Saved<Routine>[] = []): PlanChange {
  const normal = withoutDeleted(everyWeek ?? sources.plan?.days ?? EMPTY_WEEK, [...sources.routines, ...routines]);
  const weekId = weekIdAt(now);
  const isNormal = isSameWeek(thisWeek, normal);
  const needsWeek = !isNormal || sources.overrides.some((o) => o.id === weekId);
  const edits: Edit[] = [
    ...routines.map((r) => ({ kind: "routine" as const, id: r.id, data: withoutId<Routine>(r) })),
    ...(needsWeek ? [{ kind: "week" as const, id: weekId, data: isNormal ? null : { days: thisWeek } }] : []),
    ...(everyWeek ? [{ kind: "plan" as const, id: PLAN_ID, data: { days: everyWeek } }] : []),
  ];
  return { edits, undo: edits.map((edit) => currentData(sources, edit)) };
}

/* ---------- What can be changed ---------- */

/** Whether the rest of this week is the normal week, so a change to every week also changes this one. */
export const followsPlan = ({ today, days, nextWeek }: Week) => isSameWeek(days.slice(today), nextWeek.slice(today));

/**
 * This week under a plan that is new or has changed. Nothing can be late for a plan that did not exist yet, so sessions
 * on days that are over are left out, unless a workout of this week counts for them or they were `stillOpen` before.
 */
function weekUnder(days: Days, sources: WeekSources, now: number, stillOpen: Session[] = []): Days {
  const { sessions } = readWeek({ ...sources, plan: { days }, overrides: [] }, now);
  const wasOpen = (s: Session) => stillOpen.some((o) => o.day === s.day && o.routineId === s.routineId);
  return toDays(sessions.filter((s) => s.status !== "missed" || wasOpen(s)));
}

/**
 * This week for a plan that comes from somewhere else, such as a backup. It only arrives now, so the same rule holds as
 * for a new plan, also for an order of its own that this week brings along. Null when this week needs no record.
 */
export function arrivingWeek(sources: WeekSources, now: number): WeekOverride | null {
  const { days, nextWeek } = readWeek(sources, now);
  const thisWeek = weekUnder(days, sources, now);
  return isSameWeek(thisWeek, nextWeek) && !sources.overrides.length ? null : { days: thisWeek };
}

/** Starts a new plan today, with the routines it needs. */
export function startPlan(sources: WeekSources, days: Days, routines: Saved<Routine>[], now: number): PlanChange {
  const all = { ...sources, routines: [...sources.routines, ...routines] };
  return save(sources, now, { thisWeek: weekUnder(days, all, now), everyWeek: days }, routines);
}

/** `routines` are new ones that come with the change. */
export const changeThisWeek = (sources: WeekSources, thisWeek: Days, now: number, routines: Saved<Routine>[] = []): PlanChange => save(sources, now, { thisWeek }, routines);

/** Changes the plan. This week changes with it from today on, unless it has an order of its own. */
export function changeEveryWeek(sources: WeekSources, everyWeek: Days, now: number, routines: Saved<Routine>[] = []): PlanChange {
  const week = readWeek(sources, now);
  const open = week.sessions.filter((s) => s.status === "missed");
  const all = { ...sources, routines: [...sources.routines, ...routines] };
  return save(sources, now, { thisWeek: followsPlan(week) ? weekUnder(everyWeek, all, now, open) : week.days, everyWeek }, routines);
}

/** Makes the same change to this week and to every week. */
export const changeBoth = (sources: WeekSources, thisWeek: Days, everyWeek: Days, now: number): PlanChange => save(sources, now, { thisWeek, everyWeek });

/** Drops this week's own order. From today on it is the normal week again. */
export const backToPlan = (sources: WeekSources, now: number): PlanChange =>
  save(sources, now, { thisWeek: weekUnder(readWeek(sources, now).nextWeek, sources, now) });

/** Goes back to having no week at all. The routines stay. */
export function stopPlan(sources: WeekSources, now: number): PlanChange {
  const weekId = weekIdAt(now);
  const edits: Edit[] = [
    ...(sources.overrides.some((o) => o.id === weekId) ? [{ kind: "week" as const, id: weekId, data: null }] : []),
    { kind: "plan" as const, id: PLAN_ID, data: null },
  ];
  return { edits, undo: edits.map((edit) => currentData(sources, edit)) };
}

/** The same session in the normal week, if it is on the same day there. */
export function placeInPlan(week: Week, { day, index }: Place): Place | null {
  const routineId = week.days[day]?.[index];
  const isNthOfDay = week.days[day]?.slice(0, index).filter((id) => id === routineId).length ?? 0;
  const places = (week.nextWeek[day] ?? []).flatMap((id, i) => (id === routineId ? [{ day, index: i }] : []));
  return places[isNthOfDay] ?? null;
}
