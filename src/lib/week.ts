import { DAYS_IN_WEEK, MAX_SESSIONS_PER_DAY, weekOverrideId, type Plan, type WeekOverride } from "@shared/plan";
import type { Routine, Workout } from "@shared/schemas";
import { startOfWeek, type Saved } from "./training";

/** Routine ids for each weekday. Days are numbered from 0, which is Monday. */
export type Days = Plan["days"];
export type SessionStatus = "done" | "missed" | "today" | "upcoming";

/** Points at one session: its day, and its place within that day. */
export interface Place {
  day: number;
  index: number;
}

export interface Session extends Place {
  routineId: string;
  status: SessionStatus;
  /** The day it was really done, which can differ from the day it was planned for. Null while it is not done. */
  doneOn: number | null;
  /** The workout that counts for it. Null while it is not done. */
  workoutId: string | null;
}

export interface Week {
  today: number;
  days: Days;
  /** Every session of this week, in order. */
  sessions: Session[];
  /** Finished workouts of this week that were not planned, oldest first. */
  extras: Saved<Workout>[];
  /** What next week looks like, straight from the plan. */
  nextWeek: Days;
}

export interface TodayPlan {
  state: "todo" | "done" | "rest";
  /** What is still to do today. Empty unless the state is "todo". */
  todo: Session[];
  /** The next session after today. Null when nothing is planned at all. */
  next: { routineId: string; day: number; nextWeek: boolean } | null;
}

/** What a week is read from. The store has all of it. */
export interface WeekSources {
  plan: Plan | null;
  overrides: Saved<WeekOverride>[];
  routines: Saved<Routine>[];
  /** Finished workouts, in any order. */
  finished: Saved<Workout>[];
}

/** One line of a day: a session, or a workout that was not planned. */
export interface AgendaItem {
  key: string;
  status: SessionStatus;
  routineId: string | null;
  workoutId: string | null;
  /** Where to find it when moving it. Null once it is done, because what happened stays where it happened. */
  place: Place | null;
}

export const EMPTY_WEEK: Days = Array.from({ length: DAYS_IN_WEEK }, () => []);

/* ---------- Reading a week ---------- */

export const weekdayOf = (at: number) => (new Date(at).getDay() + 6) % DAYS_IN_WEEK;

/**
 * The record id for the week that holds this moment. Weeks are compared by this date and never by milliseconds:
 * clock changes make days of 23 and 25 hours, and in some places a midnight that does not exist.
 */
export const weekIdAt = (at: number) => weekOverrideId(startOfWeek(at));

/** Leaves out routines that no longer exist. Use it before showing or editing the plan itself. */
export function withoutDeleted(days: Days, routines: Pick<Saved<Routine>, "id">[]): Days {
  const known = new Set(routines.map((r) => r.id));
  return days.map((day) => day.filter((id) => known.has(id)));
}

type Planned = Place & { routineId: string };

/** Pairs each workout with one session of its routine: the same day first, then the earliest session still open. */
function matchWorkouts(planned: Planned[], workouts: Saved<Workout>[]): { doneBy: Map<Planned, Saved<Workout>>; extras: Saved<Workout>[] } {
  const doneBy = new Map<Planned, Saved<Workout>>();
  const match = (workout: Saved<Workout>, sameDay: boolean) => {
    const day = weekdayOf(workout.startedAt);
    const session = planned.find((s) => !doneBy.has(s) && s.routineId === workout.routineId && (!sameDay || s.day === day));
    if (session) doneBy.set(session, workout);
    return !!session;
  };
  const others = workouts.filter((workout) => !match(workout, true));
  return { doneBy, extras: others.filter((workout) => !match(workout, false)) };
}

function statusOf(day: number, today: number, isDone: boolean): SessionStatus {
  if (isDone) return "done";
  if (day === today) return "today";
  return day < today ? "missed" : "upcoming";
}

/** The week that holds `now`. Uses this week's own version if there is one, and ignores those of other weeks. */
export function readWeek({ plan, overrides, routines, finished }: WeekSources, now: number): Week {
  const weekId = weekIdAt(now);
  const today = weekdayOf(now);
  const nextWeek = withoutDeleted(plan?.days ?? EMPTY_WEEK, routines);
  const override = overrides.find((o) => o.id === weekId);
  const days = override ? withoutDeleted(override.days, routines) : nextWeek;

  const planned = days.flatMap((ids, day) => ids.map((routineId, index) => ({ day, index, routineId })));
  const thisWeek = finished.filter((w) => w.finishedAt !== null && weekIdAt(w.startedAt) === weekId).sort((a, b) => a.startedAt - b.startedAt);
  const { doneBy, extras } = matchWorkouts(planned, thisWeek);
  const sessions = planned.map((s) => {
    const workout = doneBy.get(s);
    return { ...s, status: statusOf(s.day, today, !!workout), doneOn: workout ? weekdayOf(workout.startedAt) : null, workoutId: workout?.id ?? null };
  });
  return { today, days, sessions, extras, nextWeek };
}

/** The workouts that were done today, planned or not. */
export const workoutsToday = ({ today, sessions, extras }: Week): string[] => [
  ...sessions.flatMap((s) => (s.doneOn === today && s.workoutId ? [s.workoutId] : [])),
  ...extras.flatMap((w) => (weekdayOf(w.startedAt) === today ? [w.id] : [])),
];

export function todayOf(week: Week): TodayPlan {
  const { sessions, nextWeek } = week;
  const todo = sessions.filter((s) => s.status === "today");
  // Any training counts as "done", also on a rest day. A day whose session was done earlier in the week is free.
  const state = todo.length ? "todo" : workoutsToday(week).length ? "done" : "rest";

  const upcoming = sessions.find((s) => s.status === "upcoming");
  if (upcoming) return { state, todo, next: { routineId: upcoming.routineId, day: upcoming.day, nextWeek: false } };
  const day = nextWeek.findIndex((ids) => ids.length > 0);
  const routineId = nextWeek[day]?.[0];
  return { state, todo, next: routineId === undefined ? null : { routineId, day, nextWeek: true } };
}

/** What to show on each day. Done sessions are on the day they were done, everything else on the day it is planned for. */
export function agendaOf({ sessions, extras }: Week): AgendaItem[][] {
  const done = [
    ...sessions.flatMap((s) => (s.doneOn === null || !s.workoutId ? [] : [{ day: s.doneOn, routineId: s.routineId, workoutId: s.workoutId }])),
    ...extras.map((w) => ({ day: weekdayOf(w.startedAt), routineId: w.routineId, workoutId: w.id })),
  ].map((item) => ({ ...item, key: item.workoutId, status: "done" as const, place: null }));
  const open = sessions.flatMap(({ day, index, routineId, status }) =>
    status === "done" ? [] : [{ day, key: `${day}-${index}`, routineId, workoutId: null, status, place: { day, index } }],
  );
  return EMPTY_WEEK.map((_, day) => [...done, ...open].filter((item) => item.day === day).map(({ day: _day, ...item }) => item));
}

/** The sessions of a week that repeats, which has no today and nothing done yet. */
export const agendaOfPlan = (days: Days): AgendaItem[][] =>
  days.map((ids, day) => ids.map((routineId, index) => ({ key: `${day}-${index}`, routineId, workoutId: null, status: "upcoming", place: { day, index } })));

/** One word for a whole day. A day with something still open says so, even if something else was done. */
export type DayState = "done" | "planned" | "open" | "rest";
export function dayStateOf(items: Pick<AgendaItem, "status">[]): DayState {
  if (!items.length) return "rest";
  if (items.some((item) => item.status === "missed")) return "open";
  return items.every((item) => item.status === "done") ? "done" : "planned";
}

/* ---------- After missed days ---------- */

interface CaughtUp {
  days: Days;
  /** Every session still to do and the day it goes to, in order. That can be the day it already had. */
  moves: { session: Session; to: number }[];
  leftovers: Session[];
}

export const isSamePlace = (a: Place, b: Place) => a.day === b.day && a.index === b.index;
/** The days of a week that has exactly these sessions. */
export const toDays = (sessions: Session[]): Days => EMPTY_WEEK.map((_, day) => sessions.filter((s) => s.day === day).map((s) => s.routineId));

/**
 * Moves missed sessions into the rest of the week, ahead of what was still to come. Each day takes as much training as
 * was planned for it. Rest days are given up only as needed, soonest first, so the week still ends with rest if it can.
 * Sessions are never brought forward. `leftovers` are the ones that no longer fit, and are not in `days`.
 *
 * `from` is the first day to use: today, or tomorrow when the day is nearly over. Today's own session then moves along.
 * `leaveOut` are sessions the person chose to let go, so that others fit.
 */
export function catchUp({ today, days, sessions }: Week, { from = today, leaveOut = [] }: { from?: number; leaveOut?: Place[] } = {}): CaughtUp {
  if (!sessions.some((s) => s.status === "missed")) return { days: toDays(sessions), moves: [], leftovers: [] };

  // Already in the right order: missed days are before today, and the rest follows.
  const waiting = sessions.filter((s) => s.status !== "done" && !leaveOut.some((place) => isSamePlace(place, s)));
  const moves: CaughtUp["moves"] = [];
  const caughtUp = toDays(sessions.filter((s) => s.status === "done"));
  const doneToday = sessions.filter((s) => s.doneOn === today).map((s) => s.routineId);

  /** How many more sessions a day can take. A session done on another day leaves its room free. */
  const roomOn = (day: number, planned: number) => Math.max(0, Math.min(planned - (day === today ? doneToday.length : 0), MAX_SESSIONS_PER_DAY - caughtUp[day]!.length));
  const roomOnTrainingDays = (from: number) => days.reduce((sum, ids, day) => (day < from ? sum : sum + roomOn(day, ids.length)), 0);

  /** The next session in line that suits this day, or -1. Avoids the same routine twice in a day when another can go instead. */
  const pickFor = (day: number) => {
    // If a routine was already done today, moving it here would hand today's workout to it and reopen the session it counted for.
    const canGo = (s: Session) => s.day <= day && !(day === today && doneToday.includes(s.routineId));
    const different = waiting.findIndex((s) => canGo(s) && !caughtUp[day]!.includes(s.routineId));
    return different >= 0 ? different : waiting.findIndex(canGo);
  };

  for (let day = from; day < DAYS_IN_WEEK; day++) {
    const planned = days[day]!.length;
    const isNeeded = waiting.length > roomOnTrainingDays(day);
    for (let room = roomOn(day, planned || (isNeeded ? 1 : 0)); room > 0; room--) {
      const index = pickFor(day);
      if (index < 0) break;
      const [session] = waiting.splice(index, 1);
      caughtUp[day]!.push(session!.routineId);
      moves.push({ session: session!, to: day });
    }
  }
  return { days: caughtUp, moves, leftovers: waiting };
}

/** From this hour, catching up starts tomorrow unless the person asks for today. */
const LATE_HOUR = 21;
/** Whether the day is nearly over. Never on a Sunday: there is no tomorrow left in this week. */
export const isLateIn = ({ today }: Pick<Week, "today">, now: number) => new Date(now).getHours() >= LATE_HOUR && today < DAYS_IN_WEEK - 1;

/** Lets the missed sessions go and keeps everything else where it is. */
export const skipMissed = ({ sessions }: Week): Days => toDays(sessions.filter((s) => s.status !== "missed"));

/* ---------- Changing days by hand ---------- */

export const isDayFull = (days: Days, day: number) => (days[day]?.length ?? 0) >= MAX_SESSIONS_PER_DAY;

/**
 * Whether this routine is on that day already. A routine goes once on a day; older weeks can still hold one twice, and
 * then each of the two can stay, change places or leave.
 */
export const isAlreadyOn = (days: Days, routineId: string, from: Place | null, day: number) => from?.day !== day && !!days[day]?.includes(routineId);

const insert = (days: Days, routineId: string, { day, index }: Place): Days => days.map((ids, i) => (i === day ? [...ids.slice(0, index), routineId, ...ids.slice(index)] : ids));

/** Adds a session, at the end of the day unless a place is given. A full day stays as it is, and so does one that has the routine. */
export function addSession(days: Days, routineId: string, day: number, index = MAX_SESSIONS_PER_DAY): Days {
  return isDayFull(days, day) || isAlreadyOn(days, routineId, null, day) ? days : insert(days, routineId, { day, index });
}

/** Whether a day has room for a session. It can always stay on its own day. */
export const hasRoomFor = (days: Days, from: Place | null, day: number) => from?.day === day || !isDayFull(days, day);
/** Whether this session can go to this day. */
export const canGoTo = (days: Days, routineId: string, from: Place | null, day: number) => hasRoomFor(days, from, day) && !isAlreadyOn(days, routineId, from, day);

export function removeSession(days: Days, { day, index }: Place): Days {
  return days.map((ids, i) => (i === day ? ids.filter((_, place) => place !== index) : ids));
}

/** The place behind the last session of a day. */
export const endOf = (day: number): Place => ({ day, index: MAX_SESSIONS_PER_DAY });

/** Where a session really lands when it is moved: the end of a day depends on how much is there already. */
export const landingPlace = (days: Days, from: Place | null, to: Place): Place => ({
  day: to.day,
  index: Math.min(to.index, (days[to.day]?.length ?? 0) - (from?.day === to.day ? 1 : 0)),
});

/** Moves a session so that it ends up at `to`. Nothing changes when there is no such session or day, or the day cannot take it. */
export function moveSession(days: Days, from: Place, to: Place): Days {
  const routineId = days[from.day]?.[from.index];
  if (routineId === undefined || !days[to.day] || !canGoTo(days, routineId, from, to.day)) return days;
  return insert(removeSession(days, from), routineId, to);
}
