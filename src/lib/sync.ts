import { PUSH_MAX_RECORDS, type PullResult, type SyncRecord } from "@shared/schemas";
import { ApiError, type api as apiRequest } from "./api";
import type { FitDb, LocalRecord } from "./db";

export type SyncResult = "synced" | "offline" | "signed_out" | "account_changed" | "storage_limit" | "failed";

const toSync = ({ id, kind, data, updatedAt }: LocalRecord) => ({ id, kind, data, updatedAt, deleted: data === null }) as SyncRecord;

/** Keeps the upload outcome only for versions still pending on this device. */
async function markUploads(db: FitDb, sent: LocalRecord[], refused: LocalRecord[]): Promise<void> {
  const tried = [...sent, ...refused];
  if (!tried.length) return;
  await db.transaction("rw", db.records, async () => {
    const current = await db.records.bulkGet(tried.map(({ id }) => id));
    await db.records.bulkPut(current.flatMap<LocalRecord>((record, i) => {
      if (!record?.dirty || record.updatedAt !== tried[i]!.updatedAt) return [];
      return i < sent.length ? [{ ...record, dirty: 0, storageBlocked: undefined }] : [{ ...record, storageBlocked: true }];
    }));
  });
}

/** The server takes 60 requests a minute. These leave room for another device of the same person. */
const QUICK_REQUESTS = 20;
const PAUSE_MS = 2_000;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Slows down once a sync turns out to be long, such as after restoring a backup of some years. */
function paced(api: typeof apiRequest, pause: typeof sleep): typeof apiRequest {
  let requests = 0;
  return async (...request) => {
    if (++requests > QUICK_REQUESTS) await pause(PAUSE_MS);
    return api(...request);
  };
}

/** Too much in one go, or something in it that the server does not take. Smaller pieces can still go through. */
const isRefused = (err: unknown) => err instanceof ApiError && (err.status === 400 || err.status === 413);

/** Sends one batch. If the server refuses it, tries one by one so a single bad record cannot block the rest. Adds what went through to `saved`. */
async function pushBatch(api: typeof apiRequest, batch: LocalRecord[], saved: LocalRecord[], refused: LocalRecord[]): Promise<boolean> {
  try {
    await api("POST", "/sync", { records: batch.map(toSync) });
    saved.push(...batch);
    return true;
  } catch (err) {
    if (!isRefused(err)) throw err;
    const full = err instanceof ApiError && err.code === "storage_limit";
    if (batch.length === 1) {
      if (full) refused.push(batch[0]!);
      return false;
    }
    const half = Math.floor(batch.length / 2);
    const parts = full ? [batch.slice(0, half), batch.slice(half)] : batch.map((record) => [record]);
    let allSaved = true;
    for (const part of parts) allSaved = (await pushBatch(api, part, saved, refused)) && allSaved;
    return allSaved;
  }
}

/** Every note makes the screens read all workouts again. Sending something twice is harmless, so a long push makes few. */
const NOTE_AFTER = 500;

async function push(db: FitDb, api: typeof apiRequest, retryBlocked: boolean): Promise<"synced" | "failed" | "storage_limit"> {
  const dirty = await db.records.where("dirty").equals(1).toArray();
  const pending = dirty.filter((record) => retryBlocked || !record.storageBlocked);
  pending.sort((a, b) => Number(a.data !== null) - Number(b.data !== null));
  const saved: LocalRecord[] = [];
  const refused: LocalRecord[] = [];
  const note = () => markUploads(db, saved.splice(0), refused.splice(0));
  let allSaved = true;
  try {
    for (let i = 0; i < pending.length; i += PUSH_MAX_RECORDS) {
      allSaved = (await pushBatch(api, pending.slice(i, i + PUSH_MAX_RECORDS), saved, refused)) && allSaved;
      if (saved.length + refused.length >= NOTE_AFTER) await note();
    }
  } finally {
    // Also when the connection broke half-way: what the server has does not need to go again.
    await note();
  }
  if (await db.records.where("dirty").equals(1).filter((record) => !!record.storageBlocked).first()) return "storage_limit";
  return allSaved ? "synced" : "failed";
}

/** Takes the server's version unless this device has a newer change that is still waiting to be sent. */
async function apply(db: FitDb, { records, cursor, hasMore }: PullResult): Promise<void> {
  await db.transaction("rw", db.tables, async () => {
    for (const { id, kind, data, updatedAt } of records) {
      const local = await db.records.get(id);
      if (local?.dirty && local.updatedAt >= updatedAt) continue;
      // What this device has just sent comes back. Writing it again would make the screens read everything again.
      if (local?.updatedAt === updatedAt && JSON.stringify(local.data) === JSON.stringify(data)) continue;
      await db.records.put({ id, kind, data, updatedAt, dirty: 0 });
    }
    await db.setCursor(cursor);
    if (!hasMore) await db.setPulled();
  });
}

async function pull(db: FitDb, api: typeof apiRequest): Promise<void> {
  let hasMore = true;
  while (hasMore) {
    const page = await api<PullResult>("GET", `/sync?since=${await db.cursor()}`);
    await apply(db, page);
    hasMore = page.hasMore;
  }
}

/** Sends this device's changes, then fetches everyone else's. Safe to repeat at any time. */
export async function syncOnce(db: FitDb, api: typeof apiRequest, pause = sleep, retryBlocked = false): Promise<SyncResult> {
  const userQuery = `userId=${encodeURIComponent(db.userId)}`;
  const request = paced((method, path, body) => api(method, `${path}${path.includes("?") ? "&" : "?"}${userQuery}`, body), pause);
  try {
    const result = await push(db, request, retryBlocked);
    await pull(db, request);
    return result;
  } catch (err) {
    if (!(err instanceof ApiError)) return "offline";
    if (err.code === "account_changed") return "account_changed";
    return err.status === 401 ? "signed_out" : "failed";
  }
}
