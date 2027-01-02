import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { SyncRecord, WorkoutSet } from "@shared/schemas";
import { PULL_PAGE_SIZE } from "../worker/routes/sync";
import { api, member, record, workout } from "./helpers";

let cookie: string;
beforeEach(async () => {
  ({ cookie } = await member());
});

const lift = (load: Partial<WorkoutSet>): WorkoutSet => ({ weightG: null, plates: null, reps: 5, durationS: null, distanceM: null, topSpeedMPerH: null, doneAt: 5, ...load });
const push = (records: unknown[], as = cookie) => api("POST", "/sync", { cookie: as, body: { records } });
const pull = async (since = 0, as = cookie) => (await api("GET", `/sync?since=${since}`, { cookie: as })).body;

describe("sync", () => {
  it("needs a signed-in person", async () => {
    expect((await api("GET", "/sync")).status).toBe(401);
    expect((await api("POST", "/sync", { body: { records: [record("a", 1)] } })).status).toBe(401);
  });

  it("checks the expected account for pulls and pushes and accepts older clients", async () => {
    const { id } = (await api("GET", "/auth/me", { cookie })).body.user;
    const other = await member();
    const path = `/sync?userId=${id}`;
    const wrong = await api("GET", path, { cookie: other.cookie });
    expect([wrong.status, wrong.body.code]).toEqual([409, "account_changed"]);
    expect((await api("POST", path, { cookie: other.cookie, body: { records: [record("mine", 1)] } })).status).toBe(409);
    expect((await pull(0, other.cookie)).records).toEqual([]);
    expect((await api("POST", path, { cookie, body: { records: [record("mine", 1)] } })).status).toBe(200);
    expect((await api("GET", path, { cookie })).body.records).toHaveLength(1);
    expect((await push([record("legacy", 1)])).status).toBe(200);
    expect((await pull()).records).toHaveLength(2);
  });

  it("enforces the record cap atomically and keeps existing records editable", async () => {
    const { id } = (await api("GET", "/auth/me", { cookie })).body.user;
    await push([record("existing", 1)]);
    await env.DB.prepare("UPDATE users SET record_count = 24999 WHERE id = ?").bind(id).run();
    const before = await pull();
    const denied = await push([record("first", 2), record("second", 2)]);
    expect([denied.status, denied.body.code]).toEqual([413, "storage_limit"]);
    expect(await pull()).toEqual(before);
    expect((await push([record("first", 2)])).status).toBe(200);
    expect((await push([record("first", 3, workout({ name: "edited" }))])).status).toBe(200);
    expect((await push([record("second", 3)])).status).toBe(413);
    const other = await member();
    expect((await push([record("second", 3)], other.cookie)).status).toBe(200);
  });

  it("counts UTF-8 bytes and lets deletions free space even on a full account", async () => {
    const { id } = (await api("GET", "/auth/me", { cookie })).body.user;
    await push([record("existing", 1, workout({ name: "abcd" }))]);
    await env.DB.prepare("UPDATE users SET record_bytes = 16777215 WHERE id = ?").bind(id).run();
    expect((await push([record("existing", 2, workout({ name: "éééé" }))])).status).toBe(413);
    expect((await push([record("existing", 2, workout({ name: "abcde" }))])).status).toBe(200);
    expect((await push([{ ...record("existing", 3), deleted: true, data: null }])).status).toBe(200);
    expect((await pull()).records[0].deleted).toBe(true);
    expect(await env.DB.prepare("SELECT record_count FROM users WHERE id = ?").bind(id).first("record_count")).toBe(1);
  });

  it("gives back exactly what was saved", async () => {
    const data = workout({
      name: "Push 💪 \"heavy\"",
      entries: [{ id: "e1", exerciseId: "Barbell_Squat", sets: [lift({ weightG: 102_500 }), lift({ plates: 7 })] }],
    });
    expect((await push([record("w1", 10, data)])).status).toBe(200);
    expect((await pull()).records).toEqual([record("w1", 10, data)]);
  });

  it("keeps the weekly plan and single changed weeks", async () => {
    const days = [["push"], [], ["pull", "run"], [], ["legs"], [], []];
    const records = [
      { id: "plan", kind: "plan", deleted: false, updatedAt: 1, data: { days } },
      { id: "week-2026-12-28", kind: "week", deleted: false, updatedAt: 2, data: { days: days.toReversed() } },
    ];
    expect((await push(records)).status).toBe(200);
    expect((await pull()).records).toEqual(records);
    expect((await push([{ ...records[0], updatedAt: 3, data: { days: days.slice(1) } }])).status).toBe(400);
  });

  it("keeps a person's own plate sizes, and settings from before there were any", async () => {
    const before = { weightUnit: "kg", distanceUnit: "km", restS: 90 };
    const settings = (updatedAt: number, data: object) => ({ id: "settings", kind: "settings", deleted: false, updatedAt, data });
    expect((await push([settings(1, before)])).status).toBe(200);
    expect((await push([settings(2, { ...before, plates: { kg: [20, 12.5, 7.5, 0.75] } })])).status).toBe(200);
    expect((await pull()).records[0].data.plates).toEqual({ kg: [20, 12.5, 7.5, 0.75] });
    expect((await push([settings(3, { ...before, plates: { kg: [0] } })])).status).toBe(400);
  });

  it("does not duplicate a retried push", async () => {
    await push([record("w1", 10)]);
    await push([record("w1", 10)]);
    expect((await pull()).records).toHaveLength(1);
  });

  it("keeps the newest change, whichever arrives last", async () => {
    await push([record("w1", 20, workout({ name: "newer" }))]);
    await push([record("w1", 10, workout({ name: "older" }))]);
    expect((await pull()).records[0].data.name).toBe("newer");
  });

  it("sends only what changed since the cursor", async () => {
    await push([record("w1", 1), record("w2", 1)]);
    const first = await pull();
    expect(first.records).toHaveLength(2);
    expect((await pull(first.cursor)).records).toHaveLength(0);
    await push([record("w1", 2, workout({ name: "edited" }))]);
    const second = await pull(first.cursor);
    expect(second.records.map((r: SyncRecord) => r.id)).toEqual(["w1"]);
    expect(second.cursor).toBeGreaterThan(first.cursor);
  });

  it("passes deletions on to other devices", async () => {
    await push([record("w1", 1)]);
    await push([{ id: "w1", kind: "workout", deleted: true, updatedAt: 2, data: null }]);
    expect((await pull()).records).toEqual([{ id: "w1", kind: "workout", deleted: true, updatedAt: 2, data: null }]);
  });

  it("keeps people's data apart, even when ids match", async () => {
    const other = await member();
    await push([record("w1", 1, workout({ name: "mine" }))]);
    expect((await pull(0, other.cookie)).records).toEqual([]);
    await push([record("w1", 99, workout({ name: "theirs" }))], other.cookie);
    expect((await pull()).records[0].data.name).toBe("mine");
  });

  it("does not let a fast clock win forever", async () => {
    await push([record("w1", Date.now() + 86_400_000, workout({ name: "fast clock" }))]);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await push([record("w1", Date.now(), workout({ name: "correct clock" }))]);
    expect((await pull()).records[0].data.name).toBe("correct clock");
  });

  it("pages through a long history without gaps or repeats", async () => {
    const total = PULL_PAGE_SIZE + 30;
    for (let i = 0; i < total; i += 50) {
      await push(Array.from({ length: Math.min(50, total - i) }, (_, j) => record(`w${i + j}`, 1)));
    }
    const first = await pull();
    const second = await pull(first.cursor);
    expect([first.hasMore, second.hasMore]).toEqual([true, false]);
    expect(new Set([...first.records, ...second.records].map((r: SyncRecord) => r.id)).size).toBe(total);
  });

  it("finds changes through an index", async () => {
    const { results } = await env.DB.prepare(
      "EXPLAIN QUERY PLAN SELECT id FROM records WHERE user_id = ? AND rev > ? ORDER BY rev LIMIT 200",
    )
      .bind("u", 0)
      .all<{ detail: string }>();
    expect(results.map((r) => r.detail).join()).toContain("idx_records_user_id_rev");
    expect(results.map((r) => r.detail).join()).not.toMatch(/SCAN|TEMP B-TREE/);
  });

  it.each([
    ["unknown kind", { ...record("a", 1), kind: "admin" }],
    ["data of another kind", { ...record("a", 1), kind: "routine" }],
    ["negative weight", record("a", 1, workout({ entries: [{ id: "e", exerciseId: "x", sets: [lift({ weightG: -1 })] }] }))],
    ["a weight and a plate count together", record("a", 1, workout({ entries: [{ id: "e", exerciseId: "x", sets: [lift({ weightG: 50_000, plates: 4 })] }] }))],
    ["missing id", { ...record("a", 1), id: "" }],
  ])("rejects %s", async (_name, bad) => {
    expect((await push([bad])).status).toBe(400);
  });

  it("rejects an empty push and one that is too big", async () => {
    expect((await push([])).status).toBe(400);
    expect((await push(Array.from({ length: 51 }, (_, i) => record(`w${i}`, 1)))).status).toBe(400);
  });
});
