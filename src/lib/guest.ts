import type { Routine, User } from "@shared/schemas";
import { PLAN_ID } from "@shared/plan";
import { native } from "@/lib/native";
import { FitDb, type LocalRecord } from "./db";

/**
 * Only the Android app works without an account: there, the data is gone when the app is uninstalled, and a browser may
 * clear it at any time. The browser tests switch it on for their local server, which is the one place this key counts.
 */
export const canBeGuest = (): boolean => native !== null || (window.location.hostname === "localhost" && localStorage.getItem("fit.test-guest") !== null);

/** Someone without an account. Accounts have a UUID, so this id, and with it the database, is never one of theirs. */
export const GUEST: User = { id: "guest", email: "" };
export const isGuest = (user: User): boolean => user.id === GUEST.id;

const GUEST_KEY = "fit.guest";

interface GuestNote {
  /**
   * "active": using the app as a guest. "waiting": signed in since, and the data still has to go to the account. "kept":
   * left out of the account, and still here for whoever continues as a guest.
   */
  state: "active" | "waiting" | "kept";
  /** New each time someone continues as a guest, so that one batch of data is never added to an account twice. */
  batch: number;
}

/** What this phone knows about its guest. Null when there is none. */
export function readGuest(): GuestNote | null {
  try {
    const note = JSON.parse(localStorage.getItem(GUEST_KEY) ?? "null") as GuestNote | null;
    return note?.state ? note : null;
  } catch {
    return null;
  }
}

const write = (note: GuestNote) => localStorage.setItem(GUEST_KEY, JSON.stringify(note));
const moveTo = (state: GuestNote["state"], from: GuestNote["state"]) => {
  const note = readGuest();
  if (note?.state === from) write({ ...note, state });
};

export const startGuest = () => write({ state: "active", batch: Date.now() });
/** Only someone who was a guest right before signing in brings the data along. */
export const guestSignedIn = () => moveTo("waiting", "active");
export const keepGuest = () => moveTo("kept", "waiting");
export const forgetGuest = () => localStorage.removeItem(GUEST_KEY);

const openGuestDb = () => new FitDb(GUEST.id);

type Row = LocalRecord;
const isLive = (row: Row | undefined): row is Row => !!row?.data;

/** The same text for the same content, whatever the order of the keys. Where a routine stands in the list does not count. */
function contentOf({ kind, data }: Row): string {
  const content = kind === "routine" ? { ...(data as Routine), sort: 0 } : data;
  const sorted = (_key: string, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => a.localeCompare(b))) : value;
  return JSON.stringify([kind, content], sorted);
}

const MAX_ID_LENGTH = 80;

/**
 * The records to write so that an account also holds what the guest made. Nothing in the account changes: its settings
 * and plan win, and something else under the same id makes the guest's record take a new one.
 */
export function guestAdditions(guestRows: Row[], accountRows: Row[], now: number): Row[] {
  const taken = new Map(accountRows.map((row) => [row.id, row]));
  const additions: Row[] = [];
  const newIds = new Map<string, string>();
  const idOf = (id: string) => newIds.get(id) ?? id;
  const ofKind = <K extends Row["kind"]>(kind: K) => guestRows.filter((row): row is Row & LocalRecord<K> => row.kind === kind && isLive(row));

  const add = (row: Row) => {
    const added: Row = { ...row, updatedAt: Math.max(now, (taken.get(row.id)?.updatedAt ?? 0) + 1), dirty: 1 };
    additions.push(added);
    taken.set(row.id, added);
  };
  const addOrReuse = (row: Row) => {
    let { id } = row;
    // The same order every time, so that a repeat finds what an earlier try has added.
    for (let n = 1, current = taken.get(id); isLive(current) && contentOf(current) !== contentOf(row); n++) {
      id = `guest${n}-${row.id}`.slice(0, MAX_ID_LENGTH);
      current = taken.get(id);
    }
    newIds.set(row.id, id);
    if (!isLive(taken.get(id))) add({ ...row, id });
  };
  const addIfFree = (row: Row) => void (isLive(taken.get(row.id)) || add(row));

  // What others point at comes first, because they have to follow a new id.
  const accountExercises = new Map(accountRows.filter((row) => row.kind === "exercise" && isLive(row)).map((row) => [contentOf(row), row.id]));
  for (const row of ofKind("exercise")) {
    const same = accountExercises.get(contentOf(row));
    if (same) newIds.set(row.id, same);
    else addOrReuse(row);
  }
  const sorts = accountRows.flatMap((row) => (row.kind === "routine" && isLive(row) ? [(row.data as Routine).sort + 1] : []));
  const firstSort = Math.max(0, ...sorts);
  for (const row of ofKind("routine")) {
    const items = row.data!.items.map((item) => ({ ...item, exerciseId: idOf(item.exerciseId) }));
    addOrReuse({ ...row, data: { ...row.data!, sort: firstSort + row.data!.sort, items } });
  }
  for (const row of ofKind("workout")) {
    const { routineId, entries } = row.data!;
    addOrReuse({
      ...row,
      data: { ...row.data!, routineId: routineId && idOf(routineId), entries: entries.map((entry) => ({ ...entry, exerciseId: idOf(entry.exerciseId) })) },
    });
  }
  ofKind("settings").forEach(addIfFree);
  // Single weeks are changes to the guest's plan. Beside another plan they would only put sessions in the wrong place.
  if (isLive(taken.get(PLAN_ID))) return additions;
  for (const row of [...ofKind("week"), ...ofKind("plan")]) addIfFree({ ...row, data: { days: row.data!.days.map((day) => day.map(idOf)) } });
  return additions;
}

export interface GuestSummary {
  workouts: number;
  routines: number;
  /** Nothing in the account can be mixed up with the guest's data. */
  isAccountEmpty: boolean;
  /** Nothing would be added. */
  isNothingNew: boolean;
}

/** What is waiting to go to this account. */
export async function guestSummary(account: FitDb): Promise<GuestSummary> {
  const guest = openGuestDb();
  try {
    const [guestRows, accountRows] = await Promise.all([guest.records.toArray(), account.records.toArray()]);
    const count = (kind: Row["kind"]) => guestRows.filter((row) => row.kind === kind && isLive(row)).length;
    const isAdded = await account.hasGuestBatch(readGuest()?.batch ?? 0);
    return {
      workouts: count("workout"),
      routines: count("routine"),
      isAccountEmpty: !accountRows.some(isLive),
      isNothingNew: isAdded || guestAdditions(guestRows, accountRows, 0).length === 0,
    };
  } finally {
    guest.close();
  }
}

/** Adds the guest's data to the account's database, all of it or nothing. The same batch counts only once. */
export async function copyGuestData(guest: FitDb, account: FitDb, batch: number): Promise<void> {
  const guestRows = await guest.records.toArray();
  await account.transaction("rw", account.tables, async () => {
    if (await account.hasGuestBatch(batch)) return;
    await account.records.bulkPut(guestAdditions(guestRows, await account.records.toArray(), Date.now()));
    await account.addGuestBatch(batch);
  });
}

async function move(account: FitDb): Promise<void> {
  const note = readGuest();
  if (note?.state !== "waiting") return;
  const guest = openGuestDb();
  try {
    await copyGuestData(guest, account, note.batch);
    // Only now that the account has everything. When the app stops before this, the next start finishes it.
    await guest.delete();
  } finally {
    guest.close();
  }
  forgetGuest();
}

let moving: Promise<void> | null = null;
/** Moves the guest's data into the account. Safe to repeat after it stopped half-way, and to call twice. */
export const moveGuestData = (account: FitDb): Promise<void> => (moving ??= move(account).finally(() => (moving = null)));
