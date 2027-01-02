import { afterEach, describe, expect, it, vi } from "vitest";
import library from "@/data/exercise-library.json";
import { applyEdits, backToPlan, changeBoth, changeEveryWeek, changeThisWeek, followsPlan, placeInPlan, startPlan, stopPlan } from "@/lib/planning";
import { GOALS, hasRuns, onTreadmill, READY_ROUTINES, trainingDays, WEEK_CHOICES, WEEK_TEMPLATES, weekFrom } from "@/lib/templates";
import { EMPTY_SET, type Saved } from "@/lib/training";
import {
  addSession,
  canGoTo,
  agendaOf,
  agendaOfPlan,
  catchUp,
  dayStateOf,
  endOf,
  hasRoomFor,
  isDayFull,
  isLateIn,
  landingPlace,
  moveSession,
  readWeek,
  removeSession,
  skipMissed,
  todayOf,
  weekIdAt,
  withoutDeleted,
  type Days,
  type Place,
  type Session,
  type WeekSources,
} from "@/lib/week";
import { movedText, nextText, noDayLeftText, stillOpenText, tooManyText, weekRange } from "@/lib/weekText";
import { DAYS_IN_WEEK, MAX_SESSIONS_PER_DAY, PLAN_ID, planSchema, weekOverrideId, weekOverrideSchema } from "@shared/plan";
import { routineSchema, type Exercise, type Routine, type Workout } from "@shared/schemas";

const [MON, TUE, WED, THU, FRI, SAT, SUN] = [0, 1, 2, 3, 4, 5, 6] as const;
/** A moment in the week of Monday 4 January 2027. Day 7 is the Monday after. */
const at = (day: number, hour = 12, minute = 0) => new Date(2027, 0, 4 + day, hour, minute).getTime();

const ROUTINES = ["push", "pull", "legs", "run", "core"];
const routine = (id: string): Saved<Routine> => ({ id, name: id, sort: 0, items: [{ id: "i", exerciseId: "squat", sets: 3 }] });
const routines = ROUTINES.map(routine);
const did = (routineId: string | null, startedAt: number, minutes = 50): Saved<Workout> => ({
  id: `${routineId}-${startedAt}`,
  name: "",
  startedAt,
  finishedAt: startedAt + minutes * 60_000,
  routineId,
  notes: "",
  entries: [{ id: "e", exerciseId: "squat", sets: [{ ...EMPTY_SET, reps: 5, doneAt: startedAt }] }],
});

/** "push | | pull+run" is push on Monday, rest on Tuesday, two sessions on Wednesday, then rest. */
const week = (text: string): Days => {
  const days = text.split("|").map((day) => day.trim().split("+").filter(Boolean));
  return Array.from({ length: DAYS_IN_WEEK }, (_, i) => days[i] ?? []);
};
const write = (days: Days) => days.map((ids) => ids.join("+")).join("|");
const same = (text: string) => write(week(text));

const PPL = "push | | pull | | legs";
const read = (text: string, finished: Saved<Workout>[], now: number) => readWeek({ plan: { days: week(text) }, overrides: [], routines, finished }, now);
const statuses = (sessions: Session[]) => sessions.map((s) => `${s.routineId} ${s.status}`);

afterEach(() => vi.unstubAllEnvs());

describe("plan records", () => {
  it("accepts exactly 7 days of up to 4 sessions", () => {
    expect(planSchema.safeParse({ days: week("") }).success).toBe(true);
    expect(planSchema.safeParse({ days: week("a+b+c+d") }).success).toBe(true);
    expect(planSchema.safeParse({ days: week("a+b+c+d+e") }).success).toBe(false);
    expect(planSchema.safeParse({ days: week("").slice(1) }).success).toBe(false);
    expect(planSchema.safeParse({ days: [...week(""), []] }).success).toBe(false);
    expect(planSchema.safeParse({ days: [[""], [], [], [], [], [], []] }).success).toBe(false);
    expect(planSchema.safeParse({ days: [["x".repeat(80)], [], [], [], [], [], []] }).success).toBe(true);
    expect(weekOverrideSchema.safeParse({ days: [["x".repeat(81)], [], [], [], [], [], []] }).success).toBe(false);
  });

  it("names a week after the date of its Monday", () => {
    expect(weekOverrideId(new Date(2026, 11, 28))).toBe("week-2026-12-28");
    expect(weekIdAt(new Date(2027, 0, 1, 9).getTime())).toBe("week-2026-12-28");
    expect(weekIdAt(new Date(2027, 0, 3, 23, 59).getTime())).toBe("week-2026-12-28");
    expect(weekIdAt(at(MON, 0, 0))).toBe("week-2027-01-04");
    expect(PLAN_ID).toBe("plan");
  });
});

describe("the sessions of a week", () => {
  it("knows what is done, missed, for today and still to come", () => {
    const { sessions, today } = read("push | run | pull+core | | legs", [did("push", at(MON))], at(WED));
    expect(today).toBe(WED);
    expect(sessions).toEqual([
      { day: MON, index: 0, routineId: "push", status: "done", doneOn: MON, workoutId: `push-${at(MON)}` },
      { day: TUE, index: 0, routineId: "run", status: "missed", doneOn: null, workoutId: null },
      { day: WED, index: 0, routineId: "pull", status: "today", doneOn: null, workoutId: null },
      { day: WED, index: 1, routineId: "core", status: "today", doneOn: null, workoutId: null },
      { day: FRI, index: 0, routineId: "legs", status: "upcoming", doneOn: null, workoutId: null },
    ]);
  });

  it("does not call today's session missed, even just before midnight", () => {
    expect(statuses(read(PPL, [], at(MON, 23, 59)).sessions)[0]).toBe("push today");
    expect(statuses(read(PPL, [], at(TUE, 0, 0)).sessions)[0]).toBe("push missed");
  });

  it("counts a session done early and one done late", () => {
    const { sessions } = read(PPL, [did("legs", at(TUE)), did("push", at(TUE, 18))], at(WED));
    expect(statuses(sessions)).toEqual(["push done", "pull today", "legs done"]);
    expect(sessions.map((s) => s.doneOn)).toEqual([TUE, null, TUE]);
  });

  it("needs two workouts for a routine planned twice", () => {
    const TWICE = "push | | | push";
    expect(statuses(read(TWICE, [did("push", at(MON))], at(FRI)).sessions)).toEqual(["push done", "push missed"]);
    expect(statuses(read(TWICE, [did("push", at(THU)), did("push", at(MON))], at(FRI)).sessions)).toEqual(["push done", "push done"]);
    expect(statuses(read("run+run", [did("run", at(MON))], at(MON, 20)).sessions)).toEqual(["run done", "run today"]);
  });

  it("matches the same day first, then the earliest session still open", () => {
    const TWICE = "push | | | push";
    expect(statuses(read(TWICE, [did("push", at(THU))], at(THU, 20)).sessions)).toEqual(["push missed", "push done"]);
    expect(statuses(read(TWICE, [did("push", at(TUE))], at(WED)).sessions)).toEqual(["push done", "push upcoming"]);
    // Thursday's workout belongs to Thursday, which leaves Tuesday's for Monday, whatever order they arrive in.
    const both = read(TWICE, [did("push", at(THU)), did("push", at(TUE))], at(FRI)).sessions;
    expect(both.map((s) => s.doneOn)).toEqual([TUE, THU]);
  });

  it("pairs repeated workouts with sessions in the order they were done", () => {
    const newestFirst = [did("push", at(THU)), did("push", at(TUE))];
    expect(read("push | | push", newestFirst, at(FRI)).sessions.map((s) => s.doneOn)).toEqual([TUE, THU]);
  });

  it("only counts finished workouts of that routine", () => {
    const unfinished = { ...did("push", at(MON)), finishedAt: null };
    expect(statuses(read("push", [unfinished, did(null, at(MON)), did("pull", at(MON))], at(MON, 20)).sessions)).toEqual(["push today"]);
  });

  it("puts a workout in the week it was started, around midnight on Sunday", () => {
    const late = did("push", at(-1, 23, 50));
    const early = did("push", at(MON, 0, 10));
    expect(statuses(read("push", [late], at(MON)).sessions)).toEqual(["push today"]);
    expect(statuses(read("push", [early], at(MON)).sessions)).toEqual(["push done"]);
    expect(read("| | | | | | push", [did("push", at(SUN, 23, 50))], at(SUN, 23, 55)).sessions[0]).toMatchObject({ status: "done", doneOn: SUN });
    expect(statuses(read("push", [did("push", at(7, 0, 10))], at(SUN, 23, 59)).sessions)).toEqual(["push missed"]);
  });

  it("ignores routines that were deleted, in the plan and in this week's own version", () => {
    const sources = { plan: { days: week("gone+push | gone") }, overrides: [], routines, finished: [did("gone", at(MON))] };
    const normal = readWeek(sources, at(WED));
    expect(normal.sessions).toEqual([{ day: MON, index: 0, routineId: "push", status: "missed", doneOn: null, workoutId: null }]);
    expect(write(normal.nextWeek)).toBe(same("push"));
    const changed = readWeek({ ...sources, overrides: [{ id: "week-2027-01-04", days: week("| | gone+pull") }] }, at(WED));
    expect(statuses(changed.sessions)).toEqual(["pull today"]);
    expect(write(catchUp(normal).days)).toBe(same("| | push"));
    expect(write(withoutDeleted(week("gone+push | gone"), routines))).toBe(same("push"));
  });

  it("uses a changed week for that week only, and starts fresh from the plan on Monday", () => {
    const sources = { plan: { days: week(PPL) }, overrides: [{ id: "week-2027-01-04", days: week("| push") }], routines, finished: [] };
    expect(write(readWeek(sources, at(SUN)).days)).toBe(same("| push"));
    expect(write(readWeek(sources, at(SUN)).nextWeek)).toBe(same(PPL));
    const nextMonday = readWeek(sources, at(7));
    expect(write(nextMonday.days)).toBe(same(PPL));
    expect(statuses(nextMonday.sessions)).toEqual(["push today", "pull upcoming", "legs upcoming"]);
  });
});

describe("clock changes", () => {
  // Node reads TZ again whenever it is set, so each test can live in a real time zone. The first check in each test proves it took effect.
  it("keeps the right days when a Sunday has 23 hours", () => {
    vi.stubEnv("TZ", "America/New_York");
    const march = (day: number, hour: number, minute = 0) => new Date(2027, 2, day, hour, minute).getTime();
    expect(march(15, 0) - march(14, 0)).toBe(23 * 3_600_000);
    const now = march(14, 23, 55);
    const { sessions } = read("push | | | | | pull | legs", [did("legs", march(14, 23, 50)), did("push", march(15, 0, 10)), did("pull", march(14, 0, 10))], now);
    expect(statuses(sessions)).toEqual(["push missed", "pull done", "legs done"]);
    expect(sessions.map((s) => s.doneOn)).toEqual([null, SUN, SUN]);
    expect(weekIdAt(now)).toBe("week-2027-03-08");
    expect(weekIdAt(march(15, 0, 10))).toBe("week-2027-03-15");
  });

  it("keeps the right days when a Sunday has 25 hours", () => {
    vi.stubEnv("TZ", "Europe/London");
    const late = new Date(2027, 9, 31, 23, 50).getTime();
    expect(new Date(2027, 10, 1).getTime() - new Date(2027, 9, 31).getTime()).toBe(25 * 3_600_000);
    expect(read("| | | | | | run", [did("run", late)], late + 60_000).sessions[0]).toMatchObject({ status: "done", doneOn: SUN });
    expect(weekIdAt(late)).toBe("week-2027-10-25");
  });

  it("still finds the week's workouts on a Sunday that has no midnight", () => {
    vi.stubEnv("TZ", "America/Santiago");
    expect(new Date(2027, 8, 5, 0).getHours()).toBe(1);
    const monday = new Date(2027, 7, 30, 18).getTime();
    expect(statuses(read("push", [did("push", monday)], new Date(2027, 8, 5, 20).getTime()).sessions)).toEqual(["push done"]);
  });
});

describe("today", () => {
  it("says what to do and what comes after", () => {
    const today = todayOf(read("push | | pull+run | | legs", [did("run", at(WED, 7))], at(WED)));
    expect(today).toMatchObject({ state: "todo", todo: [{ routineId: "pull" }], next: { routineId: "legs", day: FRI, nextWeek: false } });
  });

  it("tells a finished day from a rest day", () => {
    expect(todayOf(read(PPL, [did("push", at(MON))], at(MON, 20)))).toEqual({ state: "done", todo: [], next: { routineId: "pull", day: WED, nextWeek: false } });
    expect(todayOf(read(PPL, [did("push", at(MON))], at(TUE)))).toEqual({ state: "rest", todo: [], next: { routineId: "pull", day: WED, nextWeek: false } });
  });

  it("counts any training as done for today, and a day whose session was done early as free", () => {
    expect(todayOf(read(PPL, [did("pull", at(TUE))], at(TUE, 20))).state).toBe("done");
    expect(todayOf(read(PPL, [did(null, at(TUE))], at(TUE, 20))).state).toBe("done");
    expect(todayOf(read(PPL, [did("pull", at(TUE))], at(WED))).state).toBe("rest");
  });

  it("looks past sessions done early, and into next week's plan when this week is finished", () => {
    expect(todayOf(read(PPL, [did("pull", at(MON))], at(TUE))).next).toEqual({ routineId: "legs", day: FRI, nextWeek: false });
    expect(todayOf(read("| push", [], at(SUN))).next).toEqual({ routineId: "push", day: TUE, nextWeek: true });
    const sources = { plan: { days: week("| pull") }, overrides: [{ id: weekIdAt(at(SUN)), days: week("legs") }], routines, finished: [] };
    expect(todayOf(readWeek(sources, at(SUN))).next).toEqual({ routineId: "pull", day: TUE, nextWeek: true });
  });

  it("copes with an empty plan and with no plan", () => {
    for (const plan of [{ days: week("") }, null]) {
      const empty = readWeek({ plan, overrides: [], routines, finished: [did("push", at(MON))] }, at(WED));
      expect(empty.sessions).toEqual([]);
      expect(empty.extras.map((w) => w.routineId)).toEqual(["push"]);
      expect(todayOf(empty)).toEqual({ state: "rest", todo: [], next: null });
      expect(catchUp(empty)).toEqual({ days: week(""), moves: [], leftovers: [] });
      expect(skipMissed(empty)).toEqual(week(""));
    }
  });
});

describe("what a week shows", () => {
  const show = (text: string, finished: Saved<Workout>[], now: number) =>
    agendaOf(read(text, finished, now)).map((items) => items.map((item) => `${item.routineId} ${item.status}`).join("+"));

  it("has done sessions on the day they were done and the others on their planned day", () => {
    expect(show("push | | pull+core | | legs", [did("push", at(TUE)), did("core", at(WED, 8))], at(WED))).toEqual(["", "push done", "core done+pull today", "", "legs upcoming", "", ""]);
  });

  it("includes workouts that were not planned", () => {
    expect(show("push", [did("run", at(MON)), did(null, at(TUE))], at(WED))).toEqual(["run done+push missed", "null done", "", "", "", "", ""]);
  });

  it("points back at the session in the plan, so that it can be moved, but never at a done one", () => {
    const [monday] = agendaOf(read("push+pull", [did("push", at(MON))], at(MON, 20)));
    expect(monday!.map((item) => item.place)).toEqual([null, { day: MON, index: 1 }]);
    expect(agendaOfPlan(week("push+pull"))[MON]!.map((item) => item.place)).toEqual([{ day: MON, index: 0 }, { day: MON, index: 1 }]);
  });

  it("sums a day up in one word", () => {
    const states = (text: string, finished: Saved<Workout>[], now: number) => agendaOf(read(text, finished, now)).map(dayStateOf);
    expect(states("push | pull+run | legs | | core", [did("push", at(MON)), did("run", at(TUE))], at(WED))).toEqual(["done", "open", "planned", "rest", "planned", "rest", "rest"]);
  });
});

describe("catching up", () => {
  const after = (text: string, finished: Saved<Workout>[], now: number) => {
    const { days, leftovers } = catchUp(read(text, finished, now));
    return { days: write(days), leftovers: leftovers.map((s) => s.routineId) };
  };

  it("fits two missed days in by giving up only the rest days it needs", () => {
    expect(after("push | pull | | legs", [], at(WED))).toEqual({ days: same("| | push | pull | legs"), leftovers: [] });
    expect(after(PPL, [], at(THU))).toEqual({ days: same("| | | push | pull | legs"), leftovers: [] });
    expect(after(PPL, [], at(TUE))).toEqual({ days: same("| push | pull | | legs"), leftovers: [] });
  });

  it("does not put more on a day than was planned for it", () => {
    expect(after("push | | pull+run", [], at(WED))).toEqual({ days: same("| | push+pull | run"), leftovers: [] });
  });

  it("says which sessions no longer fit", () => {
    const sixDays = "push | pull | legs | push | pull | legs";
    expect(after(sixDays, [], at(WED))).toEqual({ days: same("| | push | pull | legs | push | pull"), leftovers: ["legs"] });
    expect(after(sixDays, [], at(SAT))).toEqual({ days: same("| | | | | push | pull"), leftovers: ["legs", "push", "pull", "legs"] });
  });

  it("offers one session on Sunday after missing everything", () => {
    expect(after(PPL, [], at(SUN))).toEqual({ days: same("| | | | | | push"), leftovers: ["pull", "legs"] });
  });

  it("leaves completed sessions where they are", () => {
    expect(after("push | pull | legs | | run", [did("push", at(MON)), did("run", at(TUE))], at(THU))).toEqual({
      days: same("push | | | pull | run+legs"),
      leftovers: [],
    });
  });

  it("changes nothing when nothing was missed", () => {
    expect(after(PPL, [did("push", at(TUE))], at(WED))).toEqual({ days: same(PPL), leftovers: [] });
  });

  it("does not fill a day on which another session was already made up", () => {
    expect(after("push | pull", [did("push", at(WED, 8))], at(WED))).toEqual({ days: same("push | | | pull"), leftovers: [] });
  });

  it("does not ask for the same routine again on the day it was done", () => {
    // Wednesday's run counts for Monday. Moving Tuesday's run to Wednesday would take that workout away from Monday.
    const now = at(WED);
    const finished = [did("run", at(WED, 8))];
    const { days } = catchUp(read("run | run | push+pull", finished, now));
    expect(write(days)).toBe(same("run | | push | run | pull"));
    expect(statuses(read(write(days), finished, now).sessions)).toEqual(["run done", "push today", "run upcoming", "pull upcoming"]);
  });

  it("avoids the same routine twice in a day when another can go there", () => {
    expect(after("run | | | | run+legs | pull | pull", [], at(FRI)).days).toBe(same("| | | | run+legs | run | pull"));
  });

  it("keeps a rest day when another day came free", () => {
    expect(after(PPL, [did("pull", at(MON))], at(TUE))).toEqual({ days: same("| | pull+push | | legs"), leftovers: [] });
  });

  it("does not bring later sessions forward into days that came free", () => {
    const finished = [did("pull", at(TUE)), did("legs", at(TUE))];
    expect(after("push | | pull | legs | | run", finished, at(WED))).toEqual({ days: same("| | pull+push | legs | | run"), leftovers: [] });
  });

  it("says which day every session goes to, also the ones that stay", () => {
    const { moves } = catchUp(read(PPL, [], at(TUE)));
    expect(moves.map(({ session, to }) => [session.routineId, session.day, to])).toEqual([
      ["push", MON, TUE],
      ["pull", WED, WED],
      ["legs", FRI, FRI],
    ]);
  });

  it("starts tomorrow when asked, and takes today's session along", () => {
    const late = read("push | pull | | legs", [], at(TUE, 22));
    expect(write(catchUp(late, { from: WED }).days)).toBe(same("| | push | pull | legs"));
    expect(write(catchUp(late).days)).toBe(same("| push | pull | legs"));
  });

  it("is late from nine in the evening, except on Sunday, when there is no tomorrow in this week", () => {
    expect(isLateIn({ today: TUE }, at(TUE, 20, 59))).toBe(false);
    expect(isLateIn({ today: TUE }, at(TUE, 21))).toBe(true);
    expect(isLateIn({ today: SAT }, at(SAT, 23))).toBe(true);
    expect(isLateIn({ today: SUN }, at(SUN, 23))).toBe(false);
  });

  it("leaves out the session the person chose, so the others fit", () => {
    const sixDays = read("push | pull | legs | push | pull | legs", [], at(TUE));
    const { days, leftovers } = catchUp(sixDays, { leaveOut: [{ day: MON, index: 0 }] });
    expect(leftovers).toEqual([]);
    expect(write(days)).toBe(same("| pull | legs | push | pull | legs"));
  });

  it("skips only the missed sessions", () => {
    const missedTwo = read("push | pull+run | | legs", [did("run", at(TUE))], at(WED));
    expect(write(skipMissed(missedTwo))).toBe(same("| run | | legs"));
  });
});

describe("changing days by hand", () => {
  const days = week("push+run | | pull");

  it("moves a session to another day or place", () => {
    expect(write(moveSession(days, { day: MON, index: 0 }, { day: WED, index: 0 }))).toBe(same("run | | push+pull"));
    expect(write(moveSession(days, { day: MON, index: 0 }, { day: WED, index: 1 }))).toBe(same("run | | pull+push"));
    expect(write(moveSession(days, { day: MON, index: 0 }, { day: MON, index: 1 }))).toBe(same("run+push | | pull"));
    expect(write(moveSession(days, { day: MON, index: 1 }, { day: MON, index: 0 }))).toBe(same("run+push | | pull"));
  });

  it("adds and removes", () => {
    expect(write(addSession(days, "core", TUE))).toBe(same("push+run | core | pull"));
    expect(write(addSession(days, "core", MON))).toBe(same("push+run+core | | pull"));
    expect(write(addSession(days, "core", MON, 1))).toBe(same("push+core+run | | pull"));
    expect(write(removeSession(days, { day: MON, index: 0 }))).toBe(same("run | | pull"));
  });

  it("knows where a session lands, also at the end of a day", () => {
    const from = { day: MON, index: 0 };
    for (const to of [endOf(WED), endOf(MON), endOf(TUE), { day: WED, index: 0 }, { day: MON, index: 1 }]) {
      const { day, index } = landingPlace(days, from, to);
      expect(moveSession(days, from, to)[day]![index]).toBe("push");
    }
    expect(landingPlace(days, null, endOf(WED))).toEqual({ day: WED, index: 1 });
  });

  it("lets a session stay on its own full day, and keeps others out", () => {
    const full = week("push+run+core+legs | pull");
    expect(hasRoomFor(full, { day: MON, index: 2 }, MON)).toBe(true);
    expect(hasRoomFor(full, { day: TUE, index: 0 }, MON)).toBe(false);
    expect(hasRoomFor(full, null, MON)).toBe(false);
    expect(hasRoomFor(full, null, TUE)).toBe(true);
  });

  it("never loses a session to a full day or a place that does not exist", () => {
    const full = week("push+run+core+legs | pull");
    expect(isDayFull(full, MON)).toBe(true);
    expect(addSession(full, "pull", MON)).toEqual(full);
    expect(moveSession(full, { day: TUE, index: 0 }, { day: MON, index: 0 })).toEqual(full);
    expect(write(moveSession(full, { day: MON, index: 3 }, { day: MON, index: 0 }))).toBe(same("legs+push+run+core | pull"));
    expect(moveSession(full, { day: WED, index: 0 }, { day: MON, index: 0 })).toEqual(full);
    expect(moveSession(full, { day: MON, index: 0 }, { day: 7, index: 0 })).toEqual(full);
  });
});

/** Throws if anything tries to change the value or what is inside it. */
function freeze<T>(value: T): T {
  if (value && typeof value === "object") Object.values(Object.freeze(value)).forEach(freeze);
  return value;
}

/** The same "random" numbers every run (mulberry32), so a failure can be repeated. */
function seeded(seed: number) {
  return (below: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * below);
  };
}

describe("any week at all", () => {
  const WEEKS = 5_000;
  const random = seeded(20_270_104);
  const some = <T,>(items: readonly T[]) => items[random(items.length)]!;
  const key = (s: Session) => `${s.day} ${s.routineId}`;

  const weeks = Array.from({ length: WEEKS }, () => {
    // Few routines make repeats common, which is where matching gets hard.
    const ids = [...ROUTINES.slice(0, 1 + random(ROUTINES.length)), "gone"];
    const days = Array.from({ length: DAYS_IN_WEEK }, () => Array.from({ length: some([0, 0, 1, 1, 1, 2, 3, 4]) }, () => some(ids)));
    const now = at(random(DAYS_IN_WEEK), 21);
    const today = new Date(now).getDate() - 4;
    const finished = Array.from({ length: random(7) }, () => did(some(ids), at(random(today + 1), random(20), random(60))));
    return freeze({ sources: { plan: { days }, overrides: [], routines, finished }, now });
  });
  /** Reads the same week again with the changed days saved as that week's own version. */
  const reread = ({ sources, now }: (typeof weeks)[number], days: Days) => readWeek({ ...sources, overrides: [{ id: weekIdAt(now), days }] }, now);

  it("never loses or repeats a session when catching up, and never changes its inputs", () => {
    for (const input of weeks) {
      const before = freeze(readWeek(input.sources, input.now));
      const { days, leftovers } = catchUp(before);
      expect([...days.flat(), ...leftovers.map((s) => s.routineId)].sort()).toEqual(before.days.flat().sort());
      expect(planSchema.safeParse({ days }).success).toBe(true);
    }
  });

  it("leaves nothing missed, keeps what was done, and leaves sessions out only when the week is full", () => {
    let withLeftovers = 0;
    for (const input of weeks) {
      const before = readWeek(input.sources, input.now);
      const { days, leftovers } = catchUp(before);
      const after = reread(input, days);
      const done = (sessions: Session[]) => sessions.filter((s) => s.status === "done").map(key);
      expect(done(after.sessions)).toEqual(done(before.sessions));
      expect(after.sessions.filter((s) => s.status === "missed")).toEqual([]);
      if (!before.sessions.some((s) => s.status === "missed")) expect(days).toEqual(before.days);

      for (let day = before.today; day < DAYS_IN_WEEK; day++) {
        const planned = before.days[day]!.length;
        const onDay = after.sessions.filter((s) => s.day === day);
        const toDo = onDay.filter((s) => s.status !== "done").length;
        expect(toDo).toBeLessThanOrEqual(Math.max(planned, 1));
        if (leftovers.length && day > before.today) expect(toDo).toBe(Math.min(Math.max(planned, 1), MAX_SESSIONS_PER_DAY - (onDay.length - toDo)));
      }
      if (leftovers.length) withLeftovers++;
    }
    // Proves the generated weeks really reach both outcomes.
    expect(withLeftovers).toBeGreaterThan(100);
    expect(withLeftovers).toBeLessThan(WEEKS - 100);
  });

  it("fits everything else in once enough is left out, or says what has no day because its routine was done today", () => {
    let checked = 0;
    for (const input of weeks) {
      const before = readWeek(input.sources, input.now);
      const tooMany = catchUp(before).leftovers.length;
      if (!tooMany) continue;
      const open = before.sessions.filter((s) => s.status !== "done");
      const leaveOut = Array.from({ length: tooMany }, () => open.splice(random(open.length), 1)[0]!);
      const { days, leftovers } = catchUp(before, { leaveOut });
      if (!before.sessions.some((s) => s.doneOn === before.today)) expect(leftovers).toEqual([]);
      expect([...days.flat(), ...[...leaveOut, ...leftovers].map((s) => s.routineId)].sort()).toEqual(before.days.flat().sort());
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("takes away exactly the missed sessions when skipping", () => {
    for (const input of weeks) {
      const before = freeze(readWeek(input.sources, input.now));
      const after = reread(input, skipMissed(before));
      const kept = before.sessions.filter((s) => s.status !== "missed");
      expect(after.sessions.map((s) => `${key(s)} ${s.status}`)).toEqual(kept.map((s) => `${key(s)} ${s.status}`));
    }
  });

  it("puts a routine on a day only once by hand, and lets go of a double from before", () => {
    const days = week("push | pull | push | pull+pull");
    expect(addSession(days, "push", MON)).toBe(days);
    expect(moveSession(days, { day: MON, index: 0 }, { day: WED, index: 0 })).toBe(days);
    expect(moveSession(days, { day: THU, index: 1 }, { day: TUE, index: 0 })).toBe(days);
    expect(canGoTo(days, "push", null, TUE)).toBe(true);
    expect(canGoTo(days, "push", { day: MON, index: 0 }, MON)).toBe(true);
    expect(moveSession(days, { day: THU, index: 0 }, { day: THU, index: 1 })).toEqual(days);
    expect(moveSession(days, { day: THU, index: 0 }, { day: SAT, index: 0 })).toEqual(week("push | pull | push | pull | | pull"));
    expect(removeSession(days, { day: THU, index: 0 })).toEqual(week("push | pull | push | pull"));
  });

  it("never changes its inputs when days are changed by hand", () => {
    for (const { sources } of weeks) {
      const { days } = sources.plan;
      const from = { day: random(DAYS_IN_WEEK), index: random(MAX_SESSIONS_PER_DAY) };
      const moved = moveSession(days, from, { day: random(DAYS_IN_WEEK), index: random(MAX_SESSIONS_PER_DAY) });
      expect(moved.flat().sort()).toEqual(days.flat().sort());
      expect(removeSession(addSession(days, "new", from.day), { day: from.day, index: days[from.day]!.length }).flat().sort()).toEqual(
        // A full day takes nothing new, so the place after its last session stays empty.
        days.flat().sort(),
      );
      todayOf(freeze(readWeek(sources, at(WED))));
      withoutDeleted(days, routines);
    }
  });
});

describe("week templates", () => {
  const all = new Map((library as Saved<Exercise>[]).map((e) => [e.id, e]));

  it("only uses exercises from the library", () => {
    const used = [...READY_ROUTINES, ...WEEK_TEMPLATES.flatMap((t) => t.routines)];
    for (const { name, items } of [...used, ...used.map(onTreadmill)]) for (const [exerciseId] of items) expect(all.has(exerciseId), `${name}: ${exerciseId}`).toBe(true);
  });

  it("has the agreed weeks, each saying how many days it takes", () => {
    expect(WEEK_TEMPLATES.map((t) => [t.name, trainingDays(t.days)])).toEqual([
      ["Push, Pull, Legs (3 days)", 3],
      ["Push, Pull, Legs (6 days)", 6],
      ["Upper and Lower", 4],
      ["Full body", 3],
      ["Weights and running", 4],
      ["Running only", 3],
      ["At home, no equipment", 3],
    ]);
    for (const { about, days } of WEEK_TEMPLATES) expect(about).toMatch(new RegExp(`${trainingDays(days)} days a week\\.$`));
  });

  it.each(WEEK_TEMPLATES.map((t) => [t.name, t] as const))("turns %s into routines and a plan that uses all of them", (_, template) => {
    const { routines: made, plan } = weekFrom(template, 5);
    expect(() => planSchema.parse(plan)).not.toThrow();
    for (const routine of made) expect(() => routineSchema.parse(routine)).not.toThrow();
    expect(made.map((r) => r.sort)).toEqual(made.map((_, i) => 5 + i));
    const nameOf = new Map(made.map((r) => [r.id, r.name]));
    expect(plan.days.map((ids) => ids.map((id) => nameOf.get(id)))).toEqual(template.days);
    expect(new Set(plan.days.flat())).toEqual(new Set(made.map((r) => r.id)));
    expect(plan.days[SUN]).toEqual([]);
  });

  it("needs no equipment at home", () => {
    const home = WEEK_TEMPLATES.find((t) => t.name === "At home, no equipment")!;
    for (const [exerciseId] of home.routines.flatMap((r) => r.items)) expect(all.get(exerciseId)?.equipment).toBe("body only");
  });

  it("offers every week once, and at most three for each answer", () => {
    expect(WEEK_CHOICES.flatMap((choice) => choice.weeks).map((w) => w.name).sort()).toEqual(WEEK_TEMPLATES.map((w) => w.name).sort());
    for (const { id } of GOALS) {
      const choices = WEEK_CHOICES.filter((choice) => choice.goal === id);
      expect(choices.length).toBeGreaterThan(0);
      expect(choices.length).toBeLessThanOrEqual(3);
    }
  });

  it("uses a routine the person already has under the same name, and makes only the others", () => {
    const own = [{ ...routine("mine"), name: " push " }, { ...routine("empty"), name: "Pull", items: [] }];
    const { routines: made, plan } = weekFrom(WEEK_TEMPLATES[0]!, 2, own);
    expect(made.map((r) => r.name)).toEqual(["Pull", "Legs"]);
    expect(plan.days[MON]).toEqual(["mine"]);
    expect(plan.days[WED]).toEqual([made[0]!.id]);
  });

  it("can put the runs on a treadmill and leaves everything else alone", () => {
    const running = WEEK_TEMPLATES.filter(hasRuns);
    expect(running.map((t) => t.name)).toEqual(["Weights and running", "Running only"]);
    for (const template of running) {
      const indoors = { ...template, routines: template.routines.map(onTreadmill) };
      expect(hasRuns(indoors)).toBe(false);
      expect(indoors.routines.map((r) => r.items.length)).toEqual(template.routines.map((r) => r.items.length));
    }
  });
});

describe("saving a week", () => {
  const nothing: WeekSources = { plan: null, overrides: [], routines: [], finished: [] };
  const withPlan = (text: string, own?: string, finished: Saved<Workout>[] = []): WeekSources => ({
    plan: { days: week(text) },
    overrides: own === undefined ? [] : [{ id: weekIdAt(at(MON)), days: week(own) }],
    routines,
    finished,
  });
  const THIS_WEEK = weekIdAt(at(MON));

  it("leaves out the days that were over when the plan was made", () => {
    const now = at(THU);
    const after = applyEdits(nothing, startPlan(nothing, week(PPL), routines, now).edits);
    expect(statuses(readWeek(after, now).sessions)).toEqual(["legs upcoming"]);
    expect(write(after.plan!.days)).toBe(same(PPL));
    // The week after is the whole plan.
    expect(statuses(readWeek(after, at(7)).sessions)).toEqual(["push today", "pull upcoming", "legs upcoming"]);
  });

  it("keeps a whole week when the plan is made on Monday, without a record for this week", () => {
    const { edits } = startPlan(nothing, week(PPL), routines, at(MON, 22));
    expect(edits.map((e) => e.kind)).toEqual(["routine", "routine", "routine", "routine", "routine", "plan"]);
  });

  it("counts what was done earlier this week, but never calls the rest late", () => {
    const sources = { ...nothing, routines, finished: [did("push", at(TUE))] };
    const after = applyEdits(sources, startPlan(sources, week(PPL), [], at(THU)).edits);
    expect(statuses(readWeek(after, at(THU)).sessions)).toEqual(["push done", "legs upcoming"]);
  });

  it("takes a new plan and its routines away again with one undo", () => {
    const { edits, undo } = startPlan(nothing, week(PPL), routines, at(THU));
    expect(applyEdits(applyEdits(nothing, edits), undo)).toEqual(nothing);
  });

  it("brings the old plan and the old order of this week back when a new plan is undone", () => {
    const before = withPlan(PPL, "| push | pull | legs");
    const made = { ...routine("new"), name: "Full body" };
    const { edits, undo } = startPlan(before, week("new | | new"), [made], at(WED));
    const after = applyEdits(before, edits);
    expect(after.routines.map((r) => r.id)).toEqual([...ROUTINES, "new"]);
    expect(applyEdits(after, undo)).toEqual(before);
  });

  it("changes only this week, and forgets its own order once it is the normal week again", () => {
    const before = withPlan(PPL);
    const changed = applyEdits(before, changeThisWeek(before, week("| push | pull | | legs"), at(MON)).edits);
    expect(write(readWeek(changed, at(MON)).days)).toBe(same("| push | pull | | legs"));
    expect(write(readWeek(changed, at(7)).days)).toBe(same(PPL));
    const back = applyEdits(changed, changeThisWeek(changed, week(PPL), at(MON)).edits);
    expect(back.overrides).toEqual([]);
  });

  it("lets this week follow a change to every week, from today on", () => {
    const before = withPlan(PPL, undefined, [did("push", at(MON))]);
    const change = changeEveryWeek(before, week("| push | | pull | legs"), at(WED));
    const after = readWeek(applyEdits(before, change.edits), at(WED));
    expect(statuses(after.sessions)).toEqual(["push done", "pull upcoming", "legs upcoming"]);
    expect(applyEdits(applyEdits(before, change.edits), change.undo)).toEqual(before);
  });

  it("keeps a session open that already was, when every week changes", () => {
    const before = withPlan(PPL);
    const after = applyEdits(before, changeEveryWeek(before, week("push | run | pull | | | legs"), at(WED)).edits);
    expect(statuses(readWeek(after, at(WED)).sessions)).toEqual(["push missed", "pull today", "legs upcoming"]);
  });

  it("leaves a week with its own order alone when every week changes", () => {
    const before = withPlan(PPL, "| | push | pull | legs");
    expect(followsPlan(readWeek(before, at(WED)))).toBe(false);
    const after = applyEdits(before, changeEveryWeek(before, week("run | | run"), at(WED)).edits);
    expect(write(readWeek(after, at(WED)).days)).toBe(same("| | push | pull | legs"));
    expect(write(readWeek(after, at(7)).days)).toBe(same("run | | run"));
  });

  it("makes one change to both when asked", () => {
    const before = withPlan(PPL);
    const after = applyEdits(before, changeBoth(before, week("| push | pull | | legs"), week("| push | pull | | legs"), at(MON)).edits);
    expect(after.overrides).toEqual([]);
    expect(write(after.plan!.days)).toBe(same("| push | pull | | legs"));
  });

  it("adds a new routine together with the change that needs it", () => {
    const before = withPlan(PPL);
    const made = routine("new");
    for (const change of [changeThisWeek(before, addSession(week(PPL), "new", SAT), at(MON), [made]), changeEveryWeek(before, addSession(week(PPL), "new", SAT), at(MON), [made])]) {
      const after = applyEdits(before, change.edits);
      expect(statuses(readWeek(after, at(MON)).sessions).at(-1)).toBe("new upcoming");
      expect(applyEdits(after, change.undo)).toEqual(before);
    }
  });

  it("can stop having a week and keeps the routines", () => {
    const before = withPlan(PPL, "push");
    const { edits, undo } = stopPlan(before, at(WED));
    expect(applyEdits(before, edits)).toEqual({ ...before, plan: null, overrides: [] });
    expect(applyEdits(applyEdits(before, edits), undo)).toEqual(before);
  });

  it("goes back to the normal week without calling days that are over late", () => {
    const before = withPlan(PPL, "| | push | pull | legs");
    const { edits, undo } = backToPlan(before, at(WED));
    const after = applyEdits(before, edits);
    expect(statuses(readWeek(after, at(WED)).sessions)).toEqual(["pull today", "legs upcoming"]);
    expect(applyEdits(after, undo)).toEqual(before);
  });

  it("puts this week back after an undo, whether it had its own order or not", () => {
    for (const before of [withPlan(PPL), withPlan(PPL, "push | pull")]) {
      const { edits, undo } = changeThisWeek(before, skipMissed(readWeek(before, at(THU))), at(THU));
      expect(edits.map((e) => e.id)).toEqual([THIS_WEEK]);
      expect(applyEdits(applyEdits(before, edits), undo)).toEqual(before);
    }
  });

  it("finds a session in the normal week only while it is on the same day there", () => {
    const placeOf = (own: string, place: Place) => placeInPlan(readWeek(withPlan("push+run | | pull", own), at(MON)), place);
    expect(placeOf("run+push", { day: MON, index: 1 })).toEqual({ day: MON, index: 0 });
    expect(placeOf("push | run", { day: TUE, index: 0 })).toBeNull();
    expect(placeOf("push | | pull+pull", { day: WED, index: 1 })).toBeNull();
  });
});

describe("the words for a week", () => {
  const nameOf = (id: string) => ({ push: "Push", pull: "Pull", legs: "Legs", run: "Run" })[id] ?? id;
  const openIn = (text: string, now: number) => stillOpenText(read(text, [], now).sessions.filter((s) => s.status === "missed"), nameOf);

  it("says what is still open and from when", () => {
    expect(openIn("push", at(WED))).toBe("Push is still open from Monday.");
    expect(openIn("push | pull", at(WED))).toBe("Push and Pull are still open from Monday and Tuesday.");
    expect(openIn("push+run", at(WED))).toBe("Push and Run are still open from Monday.");
    expect(openIn("push | push", at(WED))).toBe("Push is still open from Monday and Tuesday.");
    expect(openIn("push | pull | legs | run", at(FRI))).toBe("4 sessions are still open from Monday, Tuesday, Wednesday and Thursday.");
  });

  it("says when the next session is", () => {
    expect(nextText({ day: THU, nextWeek: false }, WED)).toBe("tomorrow");
    expect(nextText({ day: FRI, nextWeek: false }, WED)).toBe("on Friday");
    expect(nextText({ day: MON, nextWeek: true }, SUN)).toBe("tomorrow");
    expect(nextText({ day: MON, nextWeek: true }, SAT)).toBe("on Monday");
    expect(nextText({ day: WED, nextWeek: true }, WED)).toBe("on Wednesday next week");
    expect(nextText({ day: FRI, nextWeek: true }, WED)).toBe("on Friday next week");
  });

  it("says what is on the day after a move", () => {
    expect(movedText(week("| | | pull+push"), { day: THU, index: 1 }, nameOf)).toBe("Push moved to Thursday. Thursday now has Pull and Push.");
    expect(movedText(week("| | | push"), { day: THU, index: 0 }, nameOf)).toBe("Push moved to Thursday.");
  });

  it("says how many sessions have to go", () => {
    expect(tooManyText({ sessions: 4, tooMany: 1, daysLeft: 3 })).toBe("3 days left for 4 sessions. Keep three of them.");
    expect(tooManyText({ sessions: 3, tooMany: 2, daysLeft: 1 })).toBe("1 day left for 3 sessions. Keep one of them.");
    expect(tooManyText({ sessions: 6, tooMany: 1, daysLeft: 4 })).toBe("Only 5 of 6 sessions still fit this week. Keep five of them.");
  });

  it("says what has no day left after the choice", () => {
    const week = readWeek({ plan: { days: [["push"], ["push"], ["pull"], [], [], ["legs", "pull"], ["legs"]] }, overrides: [], routines, finished: [did("push", at(SAT, 7))] }, at(SAT));
    const open = week.sessions.filter((s) => s.status !== "done");
    expect(catchUp(week).leftovers).toHaveLength(3);
    // Only a push is left to do today, and that was done this morning.
    const leaveOut = open.filter((s) => s.day === WED || s.day === SAT);
    const { leftovers } = catchUp(week, { leaveOut });
    expect(noDayLeftText(leftovers, (id) => id)).toBe("There is no day left for legs either, so it is left out too.");
  });

  it("names a week by its dates, also across a new month", () => {
    expect(weekRange(at(WED))).toBe("4 to 10 January");
    expect(weekRange(at(-1))).toBe("28 December to 3 January");
  });
});
