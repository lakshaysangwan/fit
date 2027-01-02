import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { additionsTo, FROM_GUEST } from "@/lib/additions";
import { FitDb, type LocalRecord } from "@/lib/db";
import { canBeGuest, copyGuestData, forgetGuest, GUEST, guestSignedIn, guestSummary, isGuest, keepGuest, moveGuestData, readGuest, startGuest } from "@/lib/guest";
import { PLAN_ID } from "@shared/plan";
import { SETTINGS_ID, type Exercise, type Routine, type Settings, type Workout } from "@shared/schemas";

const stored = new Map<string, string>();
const location = { hostname: "localhost" };
vi.stubGlobal("localStorage", {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
});
vi.stubGlobal("window", { location });

const row = <K extends LocalRecord["kind"]>(kind: K, id: string, data: LocalRecord<K>["data"], updatedAt = 1): LocalRecord => ({ kind, id, data, updatedAt, dirty: 0 });
const workout = (name: string, exerciseId = "squat", routineId: string | null = null): Workout => ({ name, startedAt: 1, finishedAt: 2, routineId, notes: "", entries: [{ id: "e", exerciseId, sets: [] }] });
const routine = (name: string, sort = 0, exerciseId = "squat"): Routine => ({ name, sort, items: [{ id: "i", exerciseId, sets: 3 }] });
const exercise = (name: string): Exercise => ({ name, metric: "reps", muscle: "", equipment: "" });
const settings = (restS: number): Settings => ({ weightUnit: "kg", distanceUnit: "km", restS });
const plan = (id: string) => ({ days: [[id], [], [], [], [], [], []] });

/** A Monday, when no day of the week is over yet. */
const NOW = new Date(2026, 11, 28, 12).getTime();
const additions = (guest: LocalRecord[], account: LocalRecord[], now = NOW) => additionsTo(account, guest, now, FROM_GUEST);
const ids = (rows: LocalRecord[]) => rows.map((r) => r.id).toSorted();

beforeEach(() => stored.clear());

describe("who is a guest", () => {
  it("is only possible in the app, or where a local test asks for it", () => {
    expect(canBeGuest()).toBe(false);
    stored.set("fit.test-guest", "1");
    expect(canBeGuest()).toBe(true);
    location.hostname = "fit.lakshaysangwan.dev";
    expect(canBeGuest()).toBe(false);
    location.hostname = "localhost";
  });

  it("never takes an account for a guest", () => {
    expect(isGuest(GUEST)).toBe(true);
    expect(isGuest({ id: crypto.randomUUID(), email: "a@example.com" })).toBe(false);
  });

  it("brings data along only for someone who was a guest right before signing in", () => {
    guestSignedIn();
    expect(readGuest()).toBeNull();
    startGuest();
    guestSignedIn();
    expect(readGuest()?.state).toBe("waiting");
    keepGuest();
    guestSignedIn();
    expect(readGuest()?.state).toBe("kept");
  });

  it("survives a damaged note", () => {
    stored.set("fit.guest", "{");
    expect(readGuest()).toBeNull();
  });
});

describe("what is added to an account", () => {
  it("is everything when the account is empty, ready to upload", () => {
    const guest = [row("workout", "w", workout("Push")), row("routine", "r", routine("Push")), row("settings", SETTINGS_ID, settings(60)), row("plan", PLAN_ID, plan("r")), row("week", "week-2026-12-28", plan("r"))];
    const added = additions(guest, []);
    expect(ids(added)).toEqual(ids(guest));
    expect(added.every((r) => r.dirty === 1 && r.updatedAt === NOW)).toBe(true);
  });

  it("does not count days as missed that were over before the plan came to the account", () => {
    const guest = [row("routine", "r", routine("Push")), row("plan", PLAN_ID, { days: [["r"], [], [], [], ["r"], [], []] })];
    const wednesday = new Date(2026, 11, 30, 12).getTime();
    const week = additions(guest, [], wednesday).find((r) => r.kind === "week");
    expect(week).toMatchObject({ id: "week-2026-12-28", data: { days: [[], [], [], [], ["r"], [], []] } });
  });

  it("leaves the account's settings, plan and weeks as they are", () => {
    const guest = [row("settings", SETTINGS_ID, settings(60)), row("plan", PLAN_ID, plan("g")), row("week", "week-2026-12-28", plan("g"))];
    expect(additions(guest, [row("settings", SETTINGS_ID, settings(90)), row("plan", PLAN_ID, plan("a"))])).toEqual([]);
  });

  it("gives a record a new id when the account has something else under it, and what points at it follows", () => {
    const guest = [row("exercise", "x", exercise("Ring dips")), row("routine", "r", routine("Mine", 0, "x")), row("workout", "w", workout("Mine", "x", "r")), row("plan", PLAN_ID, plan("r"))];
    const account = [row("exercise", "x", exercise("Curls")), row("routine", "r", routine("Theirs")), row("workout", "w", workout("Theirs"))];
    const added = new Map(additions(guest, account).map((r) => [r.id, r]));
    expect([...added.keys()].toSorted()).toEqual(["guest1-r", "guest1-w", "guest1-x", PLAN_ID]);
    expect((added.get("guest1-r")!.data as Routine).items[0]!.exerciseId).toBe("guest1-x");
    const moved = added.get("guest1-w")!.data as Workout;
    expect([moved.routineId, moved.entries[0]!.exerciseId]).toEqual(["guest1-r", "guest1-x"]);
    expect(added.get(PLAN_ID)!.data).toEqual(plan("guest1-r"));
  });

  it("uses the account's own copy of the same exercise", () => {
    const added = additions([row("exercise", "x", exercise("Ring dips")), row("workout", "w", workout("Mine", "x"))], [row("exercise", "y", exercise("Ring dips"))]);
    expect(ids(added)).toEqual(["w"]);
    expect((added[0]!.data as Workout).entries[0]!.exerciseId).toBe("y");
  });

  it("puts routines after the account's", () => {
    const added = additions([row("routine", "g", routine("Mine", 1))], [row("routine", "a", routine("Theirs", 4))]);
    expect((added[0]!.data as Routine).sort).toBe(6);
  });

  it("is nothing the second time, also after ids had to change", () => {
    const guest = [row("workout", "w", workout("Mine", "squat", "r")), row("routine", "r", routine("Mine"))];
    const account = [row("workout", "w", workout("Theirs")), row("routine", "r", routine("Theirs", 2))];
    expect(additions(guest, [...account, ...additions(guest, account)])).toEqual([]);
  });

  it("leaves out what the guest deleted, and wins over a deleted record in the account", () => {
    expect(additions([row("workout", "w", null)], [])).toEqual([]);
    const added = additions([row("workout", "w", workout("Mine"))], [row("workout", "w", null, 500)], 100);
    expect(added[0]!.updatedAt).toBe(501);
  });
});

describe("moving into an account", () => {
  const open: FitDb[] = [];
  const database = (id: string) => {
    const db = new FitDb(id);
    open.push(db);
    return db;
  };
  const names = async (db: FitDb) => (await db.live("workout")).map((w) => w.name).toSorted();
  let account: FitDb;

  beforeEach(async () => {
    await Promise.all(open.splice(0).map((db) => db.delete()));
    account = database(crypto.randomUUID());
    const guest = database(GUEST.id);
    await guest.change("workout", "w", () => workout("Push"));
    guest.close();
    startGuest();
    guestSignedIn();
  });

  it("moves everything and leaves no guest behind", async () => {
    expect(await guestSummary(account)).toEqual({ contents: "1 workout", isAccountEmpty: true, isNothingNew: false });
    await moveGuestData(account);
    expect(await names(account)).toEqual(["Push"]);
    expect(await account.unsyncedCount()).toBe(1);
    expect(readGuest()).toBeNull();
    expect(await names(database(GUEST.id))).toEqual([]);
  });

  it("does it once when it is asked twice at the same time", async () => {
    await Promise.all([moveGuestData(account), moveGuestData(account)]);
    expect(await names(account)).toEqual(["Push"]);
  });

  it("keeps the guest's data, and adds nothing, when saving fails half-way", async () => {
    vi.spyOn(account, "addGuestBatch").mockRejectedValueOnce(new Error("disk full"));
    await expect(moveGuestData(account)).rejects.toThrow("disk full");
    expect(await names(account)).toEqual([]);
    expect(readGuest()?.state).toBe("waiting");
    expect(await names(database(GUEST.id))).toEqual(["Push"]);
    await moveGuestData(account);
    expect(await names(account)).toEqual(["Push"]);
  });

  it("only cleans up when the app stopped after adding, even if the account has changed since", async () => {
    const guest = database(GUEST.id);
    await copyGuestData(guest, account, readGuest()!.batch);
    guest.close();
    await account.change("workout", "w", () => null);
    expect((await guestSummary(account)).isNothingNew).toBe(true);
    await moveGuestData(account);
    expect(await names(account)).toEqual([]);
    expect(readGuest()).toBeNull();
  });

  it("does nothing for data that was left out", async () => {
    await account.change("workout", "a", () => workout("Theirs"));
    expect((await guestSummary(account)).isAccountEmpty).toBe(false);
    keepGuest();
    await moveGuestData(account);
    expect(await names(account)).toEqual(["Theirs"]);
    expect(await names(database(GUEST.id))).toEqual(["Push"]);
    forgetGuest();
  });
});
