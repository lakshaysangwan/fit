import { z } from "zod";
import { PLAN_ID } from "@shared/plan";
import { liveRecordSchema, SETTINGS_ID, type Workout } from "@shared/schemas";
import { additionsTo, FROM_BACKUP } from "./additions";
import type { FitDb, LocalRecord } from "./db";

/** Goes up when an older version of the app could no longer read the file. */
const FORMAT = 1;
const APP = "fit";
/** Ten thousand workouts make about 30 MB. Anything larger would only make a phone run out of memory. */
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

const WEEK_ID = /^week-\d{4}-\d\d-\d\d$/;
/** Some records are found by a fixed id. Under any other id they would be lost, and nothing else may take theirs. */
function hasRightId({ kind, id }: { kind: string; id: string }): boolean {
  if (kind === "settings") return id === SETTINGS_ID;
  if (kind === "plan") return id === PLAN_ID;
  return WEEK_ID.test(id) === (kind === "week") && id !== SETTINGS_ID && id !== PLAN_ID;
}

const recordSchema = liveRecordSchema.refine(hasRightId);
const headerSchema = z.object({ app: z.literal(APP), format: z.int().min(1) });
const backupSchema = headerSchema.extend({ madeAt: z.iso.datetime(), records: z.array(z.unknown()) });

/** A workout in progress is left out: its clock would still be running when it comes back days later. */
const isInProgress = ({ kind, data }: Pick<LocalRecord, "kind" | "data">) => kind === "workout" && (data as Workout).finishedAt === null;

export interface BackupFile {
  name: string;
  text: string;
  /** Records the server would not take either, such as a routine that has no name yet. */
  leftOut: number;
}

/** Everything that is here, in one file. It says nothing about whose it is. */
export async function makeBackup(db: FitDb, now = new Date()): Promise<BackupFile> {
  const rows = (await db.records.toArray()).filter((row) => row.data && !isInProgress(row));
  const records = rows.flatMap(({ id, kind, data, updatedAt }) => {
    const { success, data: record } = recordSchema.safeParse({ id, kind, updatedAt, deleted: false, data });
    return success ? [record] : [];
  });
  return {
    name: `fit-backup-${now.toLocaleDateString("sv")}.json`,
    text: JSON.stringify({ app: APP, format: FORMAT, madeAt: now.toISOString(), records }),
    leftOut: rows.length - records.length,
  };
}

/** The message says what is wrong in words for the person who chose the file. */
export class BackupError extends Error {}
const DAMAGED = "This backup is damaged, so nothing was added. Try another copy of the file.";

export interface Backup {
  madeAt: number;
  records: LocalRecord[];
}

/** Checking some years of training takes a slow phone seconds, so the screen gets a turn after every few records. */
const RECORDS_AT_ONCE = 50;
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));

async function readRecords(values: unknown[]): Promise<LocalRecord[]> {
  const records: LocalRecord[] = [];
  const ids = new Set<string>();
  for (const [i, value] of values.entries()) {
    if (i % RECORDS_AT_ONCE === RECORDS_AT_ONCE - 1) await breathe();
    const { success, data: record } = recordSchema.safeParse(value);
    if (!success || ids.has(record.id)) throw new BackupError(DAMAGED);
    ids.add(record.id);
    const { id, kind, data, updatedAt } = record;
    if (!isInProgress(record)) records.push({ id, kind, data, updatedAt, dirty: 1 });
  }
  return records;
}

/** Checks the whole file by the same rules as the server, so what is added can also be synced. */
export async function readBackup(text: string): Promise<Backup> {
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    throw new BackupError("This file cannot be read. Choose one that Fit made, called fit-backup and the date.");
  }
  if ((content as { app?: unknown } | null)?.app !== APP) throw new BackupError("This file is not a Fit backup.");
  const header = headerSchema.safeParse(content);
  if (!header.success) throw new BackupError(DAMAGED);
  if (header.data.format > FORMAT) throw new BackupError("This backup is from a newer version of Fit. Update Fit, then try again.");
  const backup = backupSchema.safeParse(content);
  if (!backup.success) throw new BackupError(DAMAGED);
  return { madeAt: Date.parse(backup.data.madeAt), records: await readRecords(backup.data.records) };
}

export async function openBackup(file: File): Promise<Backup> {
  if (file.size > MAX_BACKUP_BYTES) throw new BackupError("This file is too large to be a Fit backup.");
  return readBackup(await file.text());
}

/** What restoring would add. Changes nothing. */
export const missingFrom = async (db: FitDb, { records }: Backup): Promise<LocalRecord[]> => additionsTo(await db.records.toArray(), records, Date.now(), FROM_BACKUP);

/** Adds what is missing, all of it or nothing, and says what that was. */
export const restore = (db: FitDb, backup: Backup): Promise<LocalRecord[]> =>
  db.transaction("rw", db.records, async () => {
    // Looked up again, because a sync may have brought some of it since.
    const missing = await missingFrom(db, backup);
    await db.records.bulkPut(missing);
    return missing;
  });
