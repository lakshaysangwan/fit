import "fake-indexeddb/auto";
import { Dexie } from "dexie";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, OfflineError, type api } from "@/lib/api";
import { FitDb } from "@/lib/db";
import { syncOnce } from "@/lib/sync";
import type { PullResult, SyncRecord, Workout } from "@shared/schemas";

const workout = (name: string): Workout => ({ name, startedAt: 1, finishedAt: 2, routineId: null, notes: "", entries: [] });

/** A stand-in server with the same rules as worker/routes/sync.ts, plus switches for what can go wrong. */
class FakeServer {
  rows = new Map<string, SyncRecord & { rev: number }>();
  rev = 0;
  pushes = 0;
  offline = false;
  loseNextResponse = false;
  rejectIds = new Set<string>();
  storageFull = false;
  signedOut = false;
  duringPush: (() => Promise<void>) | null = null;

  api = (async (method: string, path: string, body?: { records: SyncRecord[] }) => {
    if (this.offline) throw new OfflineError();
    if (this.signedOut) throw new ApiError(401, "unauthenticated", "Sign in");
    if (method === "GET") return this.pull(Number(new URL(path, "https://fit.test").searchParams.get("since")));
    return this.push(body!.records);
  }) as typeof api;

  private pull(since: number): PullResult {
    const changed = [...this.rows.values()].filter((r) => r.rev > since).sort((a, b) => a.rev - b.rev);
    const page = changed.slice(0, 2);
    const records = page.map(({ rev: _rev, ...record }) => record as SyncRecord);
    return { records, cursor: page.at(-1)?.rev ?? since, hasMore: page.length < changed.length };
  }

  private async push(records: SyncRecord[]) {
    this.pushes++;
    if (this.storageFull && records.some((r) => !r.deleted && (!this.rows.has(r.id) ||
      JSON.stringify(r.data).length > JSON.stringify(this.rows.get(r.id)!.data).length))) {
      throw new ApiError(413, "storage_limit", "Account full");
    }
    if (records.some((r) => this.rejectIds.has(r.id))) throw new ApiError(400, "validation", "Bad record");
    for (const record of structuredClone(records)) {
      const current = this.rows.get(record.id);
      if (!current || record.updatedAt > current.updatedAt) this.rows.set(record.id, { ...record, rev: ++this.rev });
    }
    await this.duringPush?.();
    if (this.loseNextResponse) {
      this.loseNextResponse = false;
      throw new OfflineError();
    }
    return { ok: true };
  }
}

let server: FakeServer;
let phone: FitDb;
let laptop: FitDb;
let n = 0;
beforeEach(() => {
  server = new FakeServer();
  phone = new FitDb(`phone-${++n}`);
  laptop = new FitDb(`laptop-${n}`);
});
const save = (db: FitDb, id: string, name: string) => db.change("workout", id, () => workout(name));
const names = async (db: FitDb) => (await db.live("workout")).map((w) => w.name).sort();

describe("sync", () => {
  it("sends the database's owner on every push and pull", async () => {
    await save(phone, "a", "Push");
    const requests: [string, string][] = [];
    expect(await syncOnce(phone, (method, path, body) => {
      requests.push([method, path]);
      return server.api(method, path, body);
    })).toBe("synced");
    expect(requests.map(([method]) => method)).toEqual(["POST", "GET"]);
    for (const [, path] of requests) {
      expect(new URL(path, "https://fit.test").searchParams.get("userId")).toBe(phone.userId);
    }
    expect(await syncOnce(phone, async () => {
      throw new ApiError(409, "account_changed", "Wrong account");
    })).toBe("account_changed");
  });
  it("keeps workouts logged offline and sends them once back online", async () => {
    server.offline = true;
    await save(phone, "a", "Push");
    await save(phone, "b", "Pull");
    expect(await syncOnce(phone, server.api)).toBe("offline");
    expect(await names(phone)).toEqual(["Pull", "Push"]);
    expect(await phone.unsyncedCount()).toBe(2);

    server.offline = false;
    expect(await syncOnce(phone, server.api)).toBe("synced");
    expect(await phone.unsyncedCount()).toBe(0);
    await syncOnce(laptop, server.api);
    expect(await names(laptop)).toEqual(["Pull", "Push"]);
  });

  it("does not duplicate anything when the response is lost", async () => {
    await save(phone, "a", "Push");
    server.loseNextResponse = true;
    expect(await syncOnce(phone, server.api)).toBe("offline");
    expect(await phone.unsyncedCount()).toBe(1);
    expect(await syncOnce(phone, server.api)).toBe("synced");
    expect(server.rows.size).toBe(1);
    expect(await names(phone)).toEqual(["Push"]);
  });

  it("does not lose a set logged while a sync is running", async () => {
    await save(phone, "a", "one set");
    server.duringPush = async () => {
      server.duringPush = null;
      await save(phone, "a", "two sets");
    };
    await syncOnce(phone, server.api);
    expect(await names(phone)).toEqual(["two sets"]);
    expect(await phone.unsyncedCount()).toBe(1);
    await syncOnce(phone, server.api);
    expect((server.rows.get("a")!.data as Workout).name).toBe("two sets");
  });

  it("settles on the newest change on every device", async () => {
    await save(phone, "a", "first");
    await syncOnce(phone, server.api);
    await syncOnce(laptop, server.api);
    await save(phone, "a", "phone edit");
    await new Promise((resolve) => setTimeout(resolve, 5));
    await save(laptop, "a", "later laptop edit");
    await syncOnce(laptop, server.api);
    await syncOnce(phone, server.api);
    await syncOnce(laptop, server.api);
    expect([await names(phone), await names(laptop)]).toEqual([["later laptop edit"], ["later laptop edit"]]);
  });

  it("removes deleted workouts everywhere and can bring them back", async () => {
    await save(phone, "a", "Push");
    await syncOnce(phone, server.api);
    await syncOnce(laptop, server.api);
    await laptop.change("workout", "a", () => null);
    await syncOnce(laptop, server.api);
    await syncOnce(phone, server.api);
    expect(await names(phone)).toEqual([]);
    await save(phone, "a", "Push");
    await syncOnce(phone, server.api);
    await syncOnce(laptop, server.api);
    expect(await names(laptop)).toEqual(["Push"]);
  });

  it("does not let one refused record block the others", async () => {
    server.rejectIds.add("bad");
    for (const id of ["a", "bad", "c"]) await save(phone, id, id);
    expect(await syncOnce(phone, server.api)).toBe("failed");
    expect([...server.rows.keys()].sort()).toEqual(["a", "c"]);
    expect(await names(phone)).toEqual(["a", "bad", "c"]);
    expect(await phone.unsyncedCount()).toBe(1);
  });

  it("parks refused versions while still syncing deletions, smaller edits and manual retries", async () => {
    await save(phone, "shrink", "A long workout");
    await save(phone, "delete", "Delete this workout");
    expect(await syncOnce(phone, server.api)).toBe("synced");

    server.storageFull = true;
    await save(phone, "new", "New workout");
    await save(phone, "shrink", "Growing beyond the account limit");
    expect(await syncOnce(phone, server.api)).toBe("storage_limit");
    expect(await phone.hasPendingUpload()).toBe(false);
    expect(await phone.unsyncedCount()).toBe(2);
    const pushes = server.pushes;

    const reopened = new FitDb(phone.userId);
    expect(await syncOnce(reopened, server.api)).toBe("storage_limit");
    expect(server.pushes).toBe(pushes);

    await save(reopened, "shrink", "Shorter");
    await reopened.change("workout", "delete", () => null);
    expect(await syncOnce(reopened, server.api)).toBe("storage_limit");
    expect(server.rows.get("shrink")?.data).toMatchObject({ name: "Shorter" });
    expect(server.rows.get("delete")?.deleted).toBe(true);
    expect(await names(reopened)).toContain("New workout");

    server.storageFull = false;
    expect(await syncOnce(reopened, server.api, undefined, true)).toBe("synced");
    expect(await reopened.unsyncedCount()).toBe(0);
    reopened.close();
  });

  it("keeps everything when the session has ended", async () => {
    await save(phone, "a", "Push");
    server.signedOut = true;
    expect(await syncOnce(phone, server.api)).toBe("signed_out");
    expect(await phone.unsyncedCount()).toBe(1);
  });

  it("fetches a long history page by page, and sends big backlogs in batches", async () => {
    for (let i = 0; i < 120; i++) await save(phone, `w${i}`, `w${i}`);
    const pause = vi.fn(() => Promise.resolve());
    await syncOnce(phone, server.api, pause);
    expect(server.pushes).toBe(3);
    await syncOnce(laptop, server.api, pause);
    expect(await names(laptop)).toHaveLength(120);
  });

  it("slows down after 20 requests, so a restored backup stays within the server's limit", async () => {
    for (let i = 0; i < 40; i++) await save(laptop, `w${i}`, `w${i}`);
    const pause = vi.fn(() => Promise.resolve());
    // One push and 20 pages of two.
    await syncOnce(laptop, server.api, pause);
    expect(pause).toHaveBeenCalledTimes(1);
    pause.mockClear();
    await save(laptop, "one more", "");
    await syncOnce(laptop, server.api, pause);
    expect(pause).not.toHaveBeenCalled();
  });

  it("sends a batch that is too large in pieces", async () => {
    await save(phone, "a", "");
    await save(phone, "b", "");
    const limited = ((method: string, path: string, body?: { records: SyncRecord[] }) => {
      if ((body?.records.length ?? 0) > 1) throw new ApiError(413, "too_large", "Too large");
      return server.api(method as "POST", path, body);
    }) as typeof api;
    expect(await syncOnce(phone, limited)).toBe("synced");
    expect(server.rows.size).toBe(2);
  });

  it("remembers what went through when the connection breaks in a long push", async () => {
    for (let i = 0; i < 120; i++) await save(phone, `w${i}`, `w${i}`);
    server.duringPush = () => Promise.resolve(void (server.offline = server.pushes === 2));
    expect(await syncOnce(phone, server.api)).toBe("offline");
    expect(await phone.unsyncedCount()).toBe(20);
  });

  it("does not write again what comes back unchanged", async () => {
    await save(phone, "a", "Push");
    await save(laptop, "b", "Pull");
    await syncOnce(laptop, server.api);
    const put = vi.spyOn(phone.records, "put");
    await syncOnce(phone, server.api);
    expect(put.mock.calls.map(([record]) => record.id)).toEqual(["b"]);
  });

  it("applies rapid changes one after another", async () => {
    await save(phone, "a", "");
    await Promise.all(Array.from({ length: 20 }, () => phone.change("workout", "a", (w) => ({ ...w!, name: `${w!.name}x` }))));
    expect(await names(phone)).toEqual(["x".repeat(20)]);
  });
});

describe("the first download", () => {
  /** A device as it was before the flag existed. */
  const oldDevice = async (name: string, records: object[]) => {
    const old = new Dexie(`fit-${name}`);
    old.version(1).stores({ records: "id, kind, dirty", meta: "key" });
    await old.table("records").bulkPut(records);
    old.close();
    return new FitDb(name);
  };

  it("is done after one complete sync, even when the account is empty", async () => {
    expect(await phone.hasPulled()).toBe(false);
    await syncOnce(phone, server.api);
    expect(await phone.cursor()).toBe(0);
    expect(await phone.hasPulled()).toBe(true);
  });

  it("is not done while the server cannot be reached or refuses", async () => {
    server.offline = true;
    await syncOnce(phone, server.api);
    server.offline = false;
    server.signedOut = true;
    await syncOnce(phone, server.api);
    expect(await phone.hasPulled()).toBe(false);
  });

  it("is not done when the connection drops halfway, and picks up from there", async () => {
    for (const id of ["a", "b", "c"]) await save(phone, id, id);
    await syncOnce(phone, server.api);
    let pages = 0;
    const dropsAfterOnePage = (async (...args: Parameters<typeof api>) => {
      if (++pages > 1) throw new OfflineError();
      return server.api(...args);
    }) as typeof api;
    expect(await syncOnce(laptop, dropsAfterOnePage)).toBe("offline");
    expect(await names(laptop)).toEqual(["a", "b"]);
    expect(await laptop.hasPulled()).toBe(false);

    await syncOnce(laptop, server.api);
    expect(await names(laptop)).toEqual(["a", "b", "c"]);
    expect(await laptop.hasPulled()).toBe(true);
  });

  it("stays done when the device goes offline later", async () => {
    await syncOnce(phone, server.api);
    server.offline = true;
    await syncOnce(phone, server.api);
    expect(await phone.hasPulled()).toBe(true);
  });

  it("is not asked of a device that held data before this was recorded", async () => {
    const device = await oldDevice(`old-${n}`, [{ id: "a", kind: "workout", data: workout("Push"), updatedAt: 1, dirty: 0 }]);
    expect(await device.hasPulled()).toBe(true);
    expect(await names(device)).toEqual(["Push"]);
  });

  it("is asked of an older device that never received anything", async () => {
    expect(await (await oldDevice(`blank-${n}`, [])).hasPulled()).toBe(false);
  });
});
