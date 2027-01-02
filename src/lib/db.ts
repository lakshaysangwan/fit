import { Dexie, type Table } from "dexie";
import type { RecordData, RecordKind } from "@shared/schemas";

export interface LocalRecord<K extends RecordKind = RecordKind> {
  id: string;
  kind: K;
  /** Null once deleted. */
  data: RecordData[K] | null;
  updatedAt: number;
  /** 1 until the server has this version. A number because IndexedDB cannot index booleans. */
  dirty: 0 | 1;
  /** This version was refused because its account reached the storage limit. */
  storageBlocked?: true;
}

const CURSOR_KEY = "cursor";
/** Set once everything in the account has been downloaded. The cursor cannot tell: in an empty account it stays 0. */
const PULLED_KEY = "pulled";
/** Followed by the number of a batch of guest data that was added to this account. */
const GUEST_BATCH_KEY = "guest-";

/** Everything on this device, in a database of its own per person. The screens read only from here. */
export class FitDb extends Dexie {
  records!: Table<LocalRecord, string>;
  private meta!: Table<{ key: string; value: number }, string>;

  constructor(readonly userId: string) {
    super(`fit-${userId}`);
    this.version(1).stores({ records: "id, kind, dirty", meta: "key" });
    // Runs only on devices that were in use before the flag existed. What they hold came from a download.
    this.version(2).upgrade(async (tx) => {
      if (await tx.table("records").count()) await tx.table("meta").put({ key: PULLED_KEY, value: 1 });
    });
  }

  async cursor(): Promise<number> {
    return (await this.meta.get(CURSOR_KEY))?.value ?? 0;
  }

  async setCursor(value: number): Promise<void> {
    await this.meta.put({ key: CURSOR_KEY, value });
  }

  /** False until the first download is complete. Before that, a missing record says nothing about the account. */
  async hasPulled(): Promise<boolean> {
    return (await this.meta.get(PULLED_KEY)) !== undefined;
  }

  async setPulled(): Promise<void> {
    await this.meta.put({ key: PULLED_KEY, value: 1 });
  }

  async hasGuestBatch(batch: number): Promise<boolean> {
    return (await this.meta.get(GUEST_BATCH_KEY + batch)) !== undefined;
  }

  async addGuestBatch(batch: number): Promise<void> {
    await this.meta.put({ key: GUEST_BATCH_KEY + batch, value: batch });
  }

  /** Applies `change` to the stored version in one transaction, so quick taps never overwrite each other. */
  async change<K extends RecordKind>(kind: K, id: string, change: (current: RecordData[K] | null) => RecordData[K] | null): Promise<void> {
    await this.transaction("rw", this.records, async () => {
      const current = (await this.records.get(id)) as LocalRecord<K> | undefined;
      const data = change(current?.data ?? null);
      // Always later than the version it replaces, even if this device's clock runs slow.
      const updatedAt = Math.max(Date.now(), (current?.updatedAt ?? 0) + 1);
      await this.records.put({ id, kind, data, updatedAt, dirty: 1 });
    });
  }

  async live<K extends RecordKind>(kind: K): Promise<(RecordData[K] & { id: string })[]> {
    const rows = (await this.records.where("kind").equals(kind).toArray()) as LocalRecord<K>[];
    return rows.flatMap((row) => (row.data ? [{ ...row.data, id: row.id }] : []));
  }

  async hasPendingUpload(): Promise<boolean> {
    return !!(await this.records.where("dirty").equals(1).filter((record) => !record.storageBlocked).first());
  }

  unsyncedCount(): Promise<number> {
    return this.records.where("dirty").equals(1).count();
  }
}
