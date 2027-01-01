import type { User } from "@shared/schemas";
import { native } from "@/lib/native";
import { additionsTo, FROM_GUEST, inWords, isLive } from "./additions";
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
/** Someone changed their mind about data that was left out: `moveGuestData` takes it from here. */
export const unkeepGuest = () => moveTo("waiting", "kept");
export const forgetGuest = () => localStorage.removeItem(GUEST_KEY);

const openGuestDb = () => new FitDb(GUEST.id);

const guestAdditions = (guestRows: LocalRecord[], accountRows: LocalRecord[], now: number) => additionsTo(accountRows, guestRows, now, FROM_GUEST);

export interface GuestSummary {
  /** What the guest has, in words. */
  contents: string;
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
    const isAdded = await account.hasGuestBatch(readGuest()?.batch ?? 0);
    return {
      contents: inWords(guestRows.filter(isLive)) || "data",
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

/** Deletes what was left out of the account. */
export async function deleteKeptGuest(): Promise<void> {
  if (readGuest()?.state !== "kept") return;
  const guest = openGuestDb();
  try {
    await guest.delete();
  } finally {
    guest.close();
  }
  forgetGuest();
}
