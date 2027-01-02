import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { additionsTo, FROM_BACKUP, inWords } from "@/lib/additions";
import { MAX_BACKUP_BYTES, makeBackup, missingFrom, openBackup, readBackup, restore } from "@/lib/backup";
import { FitDb, type LocalRecord } from "@/lib/db";
import { PLAN_ID } from "@shared/plan";
import { pushSchema, SETTINGS_ID, type RecordData, type RecordKind, type Workout } from "@shared/schemas";

const set = { weightG: 60_000, plates: null, reps: 5, durationS: null, distanceM: null, topSpeedMPerH: null, doneAt: 5 };
const workout = (name: string, part: Partial<Workout> = {}): Workout => ({ name, startedAt: 1, finishedAt: 2, routineId: "r", notes: "Zoë 💪", entries: [{ id: "e", exerciseId: "x", sets: [set] }], ...part });
const routine = (name: string) => ({ name, sort: 0, items: [{ id: "i", exerciseId: "x", sets: 3 }] });
const plan = (id: string) => ({ days: [[id], [], [], [], [], [], []] });
const WEEK = "week-2026-12-28";

const open: FitDb[] = [];
const database = () => {
  const db = new FitDb(crypto.randomUUID());
  open.push(db);
  return db;
};
const put = <K extends RecordKind>(db: FitDb, kind: K, id: string, data: RecordData[K]) => db.change(kind, id, () => data);
const content = async (db: FitDb) => (await db.records.toArray()).filter((r) => r.data).map(({ id, kind, data }) => ({ id, kind, data })).toSorted((a, b) => a.id.localeCompare(b.id));

async function fill(db: FitDb): Promise<void> {
  await put(db, "exercise", "x", { name: "Ring dips", metric: "reps", muscle: "Chest", equipment: "" });
  await put(db, "routine", "r", routine("Push"));
  await put(db, "workout", "w", workout("Push"));
  await put(db, "settings", SETTINGS_ID, { weightUnit: "lb", distanceUnit: "mi", restS: 60, plates: { lb: [45, 10] } });
  await put(db, "plan", PLAN_ID, plan("r"));
  await put(db, "week", WEEK, plan("r"));
}
const save = async (db: FitDb) => (await makeBackup(db, new Date("2027-01-02T10:00:00Z"))).text;
/** A good file with something changed in it. */
const changed = async (change: (file: { [key: string]: unknown; records: Record<string, unknown>[] }) => unknown) => {
  const db = database();
  await fill(db);
  const file = JSON.parse(await save(db)) as Parameters<typeof change>[0];
  change(file);
  return JSON.stringify(file);
};

/** Noon on a day of the week that `WEEK` stands for. */
const on = (weekday: number) => new Date(2026, 11, 28 + weekday, 12).getTime();
const setNow = (at: number) => vi.useFakeTimers({ toFake: ["Date"], now: at });
afterEach(() => void vi.useRealTimers());

beforeEach(async () => {
  // A Monday, when no day of the week is over yet.
  setNow(on(0));
  await Promise.all(open.splice(0).map((db) => db.delete()));
});

describe("a backup", () => {
  it("brings everything back on an empty phone, ready to sync", async () => {
    const [old, fresh] = [database(), database()];
    await fill(old);
    const backup = await readBackup(await save(old));
    expect(inWords(backup.records)).toBe("1 workout, 1 routine, 1 exercise of your own, a weekly plan and settings");
    await restore(fresh, backup);
    expect(await content(fresh)).toEqual(await content(old));
    expect(await fresh.unsyncedCount()).toBe(6);
  });

  it("says nothing about the person, and leaves out what was deleted or is in progress", async () => {
    const db = database();
    await fill(db);
    await put(db, "workout", "gone", workout("Gone"));
    await db.change("workout", "gone", () => null);
    await put(db, "workout", "now", workout("Now", { finishedAt: null }));
    const { name, text, leftOut } = await makeBackup(db, new Date(2027, 0, 2, 10));
    expect([name, leftOut]).toEqual(["fit-backup-2027-01-02.json", 0]);
    const file = JSON.parse(text) as { records: { id: string }[] };
    expect(Object.keys(file)).toEqual(["app", "format", "madeAt", "records"]);
    expect(file.records.map((r) => r.id).toSorted()).toEqual(["plan", "r", "settings", "w", WEEK, "x"].toSorted());
    expect(text).not.toContain(db.name.replace("fit-", ""));
  });

  it("leaves out what could not be restored, and counts it", async () => {
    const db = database();
    await fill(db);
    await put(db, "routine", "unnamed", routine(""));
    const { text, leftOut } = await makeBackup(db);
    expect(leftOut).toBe(1);
    expect((await readBackup(text)).records).toHaveLength(6);
  });
});

describe("restoring", () => {
  it("adds nothing twice, and nothing that was changed since", async () => {
    const db = database();
    await fill(db);
    const backup = await readBackup(await save(db));
    expect(await missingFrom(db, backup)).toEqual([]);
    await put(db, "workout", "w", workout("Push, corrected"));
    await put(db, "routine", "r", routine("Push day"));
    const before = await content(db);
    expect(await restore(db, backup)).toEqual([]);
    expect(await content(db)).toEqual(before);
  });

  it("brings back only what was deleted, later than the deletion", async () => {
    const db = database();
    await fill(db);
    await put(db, "workout", "other", workout("Other"));
    const backup = await readBackup(await save(db));
    await db.change("workout", "w", () => null);
    const deletedAt = (await db.records.get("w"))!.updatedAt;
    const added = await restore(db, backup);
    expect(added.map((r) => r.id)).toEqual(["w"]);
    expect(added[0]!.updatedAt).toBeGreaterThan(deletedAt);
    expect((await restore(db, backup)).length).toBe(0);
  });

  it("keeps the settings and plan that are here, and leaves single weeks of another plan out", async () => {
    const [old, db] = [database(), database()];
    await fill(old);
    await put(db, "settings", SETTINGS_ID, { weightUnit: "kg", distanceUnit: "km", restS: 90 });
    await put(db, "plan", PLAN_ID, plan("mine"));
    const added = await restore(db, await readBackup(await save(old)));
    expect(added.map((r) => r.id).toSorted()).toEqual(["r", "w", "x"]);
    expect((await db.live("settings"))[0]!.restS).toBe(90);
  });

  it("brings a deleted week back beside the same plan", async () => {
    const db = database();
    await fill(db);
    const backup = await readBackup(await save(db));
    await db.change("week", WEEK, () => null);
    expect((await restore(db, backup)).map((r) => r.id)).toEqual([WEEK]);
  });

  it("gives a record a new id when another kind has it, and what points at it follows", () => {
    const row = <K extends RecordKind>(kind: K, id: string, data: RecordData[K]): LocalRecord => ({ kind, id, data, updatedAt: 1, dirty: 0 });
    const here = [row("workout", "r", workout("Something else"))];
    const rows = [row("routine", "r", routine("Push")), row("workout", "w", workout("Push"))];
    const added = additionsTo(here, rows, 5, FROM_BACKUP);
    expect(added.map((r) => r.id)).toEqual(["backup1-r", "w"]);
    expect((added[1]!.data as Workout).routineId).toBe("backup1-r");
    expect(additionsTo([...here, ...added], rows, 6, FROM_BACKUP)).toEqual([]);
  });

  it("adds all of it or nothing", async () => {
    const [old, db] = [database(), database()];
    await fill(old);
    const backup = await readBackup(await save(old));
    const put = vi.spyOn(db.records, "bulkPut").mockImplementationOnce(((rows: LocalRecord[]) => db.records.add(rows[0]!).then(() => Promise.reject(new Error("disk full")))) as never);
    await expect(restore(db, backup)).rejects.toThrow("disk full");
    expect(await db.records.count()).toBe(0);
    put.mockRestore();
    expect(await restore(db, backup)).toHaveLength(6);
  });
});

describe("a file that is not right", () => {
  it.each([
    ["no JSON", "Date,Workout,Exercise", /cannot be read/],
    ["an empty file", "", /cannot be read/],
    ["a cut-off file", '{"app":"fit","format":1,"madeAt":"20', /cannot be read/],
    ["null", "null", /not a Fit backup/],
    ["a list", "[]", /not a Fit backup/],
    ["another app's file", '{"app":"strong","format":1,"records":[]}', /not a Fit backup/],
    ["no format", '{"app":"fit","records":[]}', /damaged/],
    ["a newer format, whatever is in it", '{"app":"fit","format":2,"things":{}}', /newer version/],
  ])("is refused with the reason: %s", async (_name, text, message) => {
    await expect(readBackup(text)).rejects.toThrow(message);
  });

  it.each<[string, Parameters<typeof changed>[0]]>([
    ["a wrong value in one record", (f) => (f.records.find((r) => r.id === "w")!.data = { ...workout("Push"), startedAt: "1" })],
    ["a weight past the limit", (f) => (f.records.find((r) => r.id === "w")!.data = workout("Push", { entries: [{ id: "e", exerciseId: "x", sets: [{ ...set, weightG: 1e12 }] }] }))],
    ["an unknown kind", (f) => (f.records[0]!.kind = "user")],
    ["a deleted record", (f) => Object.assign(f.records[0]!, { deleted: true, data: null })],
    ["the same id twice", (f) => f.records.push(f.records[0]!)],
    ["settings under another id", (f) => (f.records.find((r) => r.kind === "settings")!.id = "mine")],
    ["a workout in the place of the plan", (f) => Object.assign(f.records.find((r) => r.id === "plan")!, { kind: "workout", data: workout("Push") })],
    ["a week with a made-up id", (f) => (f.records.find((r) => r.kind === "week")!.id = "week-1")],
    ["no list of records", (f) => Object.assign(f, { records: { length: 1 } })],
    ["no date", (f) => (f.madeAt = "yesterday")],
  ])("is refused as a whole for %s", async (_name, change) => {
    const text = await changed(change);
    await expect(readBackup(text)).rejects.toThrow(/damaged/);
  });

  it("cannot bring in anything beside the data", async () => {
    const text = (await changed((f) => Object.assign(f.records.find((r) => r.id === "w")!, { dirty: 0, userId: "x" }))).replace('"notes":', '"__proto__":{"isAdmin":true},"extra":1,"notes":');
    const record = (await readBackup(text)).records.find((r) => r.id === "w")!;
    expect(Object.keys(record).toSorted()).toEqual(["data", "dirty", "id", "kind", "updatedAt"]);
    expect(record.data).toEqual(workout("Push"));
    expect(({} as { isAdmin?: boolean }).isAdmin).toBeUndefined();
  });

  it("is not even opened when it is too large", async () => {
    const text = vi.fn();
    await expect(openBackup({ size: MAX_BACKUP_BYTES + 1, text } as never)).rejects.toThrow(/too large/);
    expect(text).not.toHaveBeenCalled();
  });
});

it("handles ten thousand workouts within the size limit, in pieces the server takes", async () => {
  const entries = Array.from({ length: 6 }, (_, e) => ({ id: crypto.randomUUID(), exerciseId: `Exercise_${e}`, sets: Array(4).fill(set) as (typeof set)[] }));
  const db = database();
  await db.records.bulkPut(Array.from({ length: 10_000 }, (_, i) => ({ id: `w${i}`, kind: "workout", data: workout(`Day ${i}`, { entries }), updatedAt: 1, dirty: 0 })));
  const { text } = await makeBackup(db);
  expect(text.length).toBeLessThan(MAX_BACKUP_BYTES);
  const started = performance.now();
  const { records } = await readBackup(text);
  console.log(`${Math.round(text.length / 1e6)} MB read and checked in ${Math.round(performance.now() - started)} ms`);
  expect(records).toHaveLength(10_000);
  const push = { records: records.slice(0, 50).map(({ dirty: _dirty, ...record }) => ({ ...record, deleted: false })) };
  expect(pushSchema.safeParse(push).success).toBe(true);
  expect(JSON.stringify(push).length).toBeLessThan(1024 * 1024);
}, 30_000);

describe("a plan that arrives in the middle of a week", () => {
  const THURSDAY = 3;
  const days = (...ids: string[][]) => ({ days: [...ids, ...Array.from({ length: 7 - ids.length }, () => [])] });
  const fileWith = async (week: ReturnType<typeof days> | null, workouts: Workout[] = []) => {
    const db = database();
    await put(db, "routine", "push", routine("Push"));
    await put(db, "routine", "pull", routine("Pull"));
    for (const [i, w] of workouts.entries()) await put(db, "workout", `w${i}`, w);
    await put(db, "plan", PLAN_ID, days(["push"], ["pull"], [], ["push"], ["pull"]));
    await put(db, "week", "week-2026-12-21", days(["pull"]));
    if (week) await put(db, "week", WEEK, week);
    return readBackup(await save(db));
  };
  const weekIn = async (db: FitDb, id = WEEK) => (await db.records.get(id))?.data;

  it("counts days that were over as done when there is a workout for them, and never as missed", async () => {
    setNow(on(THURSDAY));
    const db = database();
    const backup = await fileWith(null, [workout("Push", { routineId: "push", startedAt: on(0), finishedAt: on(0) + 1 })]);
    await restore(db, backup);
    expect(await weekIn(db)).toEqual(days(["push"], [], [], ["push"], ["pull"]));
    expect((await db.records.get(PLAN_ID))?.data).toEqual(days(["push"], ["pull"], [], ["push"], ["pull"]));
    expect(await restore(db, backup)).toEqual([]);
  });

  it("keeps what was changed for single weeks", async () => {
    setNow(on(THURSDAY));
    const db = database();
    const backup = await fileWith(days(["push"], [], [], [], [], ["pull"]));
    await restore(db, backup);
    expect(await weekIn(db)).toEqual(days([], [], [], [], [], ["pull"]));
    expect(await weekIn(db, "week-2026-12-21")).toEqual(days(["pull"]));
    expect(await restore(db, backup)).toEqual([]);
  });

  it("adds nothing for this week when no day of the plan was over", async () => {
    const db = database();
    const backup = await fileWith(null);
    await restore(db, backup);
    expect(await weekIn(db)).toBeUndefined();
    expect(await restore(db, backup)).toEqual([]);
  });

  it("adds nothing twice when this week's own order comes down to the normal week", async () => {
    setNow(on(THURSDAY));
    const db = database();
    const file = await fileWith(null);
    const rows = file.records.map((r) => (r.id === PLAN_ID ? { ...r, data: days([], [], [], ["push"]) } : r));
    const backup = { ...file, records: [...rows, { id: WEEK, kind: "week", data: days(["pull"], [], [], ["push"]), updatedAt: 1, dirty: 1 } satisfies LocalRecord] };
    await restore(db, backup);
    expect(await weekIn(db)).toEqual(days([], [], [], ["push"]));
    expect(await restore(db, backup)).toEqual([]);
  });

  it("leaves a plan that was here alone, with what was missed in it", async () => {
    setNow(on(THURSDAY));
    const db = database();
    await put(db, "routine", "push", routine("Push"));
    await put(db, "plan", PLAN_ID, days(["push"]));
    await restore(db, await fileWith(null));
    expect(await weekIn(db)).toBeUndefined();
  });
});
