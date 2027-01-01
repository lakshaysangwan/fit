import { PUSH_MAX_RECORDS, type PullResult, type SyncRecord } from "@shared/schemas";
import { ApiError, type api as apiRequest } from "./api";
import type { FitDb, LocalRecord } from "./db";

export type SyncResult = "synced" | "offline" | "signed_out" | "failed";

const toSync = ({ id, kind, data, updatedAt }: LocalRecord) => ({ id, kind, data, updatedAt, deleted: data === null }) as SyncRecord;

/** Marks records as saved, except any that changed again while the request was on its way. */
async function markSaved(db: FitDb, sent: LocalRecord[]): Promise<void> {
  await db.transaction("rw", db.records, async () => {
    for (const record of sent) {
      const current = await db.records.get(record.id);
      if (current?.updatedAt === record.updatedAt) await db.records.update(record.id, { dirty: 0 });
    }
  });
}

/** Sends one batch. If the server refuses it, tries one by one so a single bad record cannot block the rest. */
async function pushBatch(db: FitDb, api: typeof apiRequest, batch: LocalRecord[]): Promise<boolean> {
  try {
    await api("POST", "/sync", { records: batch.map(toSync) });
    await markSaved(db, batch);
    return true;
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 400)) throw err;
    if (batch.length === 1) return false;
    let allSaved = true;
    for (const record of batch) allSaved = (await pushBatch(db, api, [record])) && allSaved;
    return allSaved;
  }
}

async function push(db: FitDb, api: typeof apiRequest): Promise<boolean> {
  const dirty = await db.records.where("dirty").equals(1).toArray();
  let allSaved = true;
  for (let i = 0; i < dirty.length; i += PUSH_MAX_RECORDS) {
    allSaved = (await pushBatch(db, api, dirty.slice(i, i + PUSH_MAX_RECORDS))) && allSaved;
  }
  return allSaved;
}

/** Takes the server's version unless this device has a newer change that is still waiting to be sent. */
async function apply(db: FitDb, { records, cursor, hasMore }: PullResult): Promise<void> {
  await db.transaction("rw", db.tables, async () => {
    for (const { id, kind, data, updatedAt } of records) {
      const local = await db.records.get(id);
      if (local?.dirty && local.updatedAt >= updatedAt) continue;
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
export async function syncOnce(db: FitDb, api: typeof apiRequest): Promise<SyncResult> {
  try {
    const allSaved = await push(db, api);
    await pull(db, api);
    return allSaved ? "synced" : "failed";
  } catch (err) {
    if (!(err instanceof ApiError)) return "offline";
    return err.status === 401 ? "signed_out" : "failed";
  }
}
