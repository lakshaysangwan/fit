import { and, asc, eq, gt } from "drizzle-orm";
import { Hono } from "hono";
import { pullSchema, pushSchema, type PullResult, type SyncRecord } from "@shared/schemas";
import { getDb } from "../db";
import { records } from "../db/schema";
import { rateLimit } from "../lib/guards";
import { apiError, parseWith, readJson } from "../lib/http";
import { requireUser } from "../lib/session";
import type { AppEnv } from "../types";

export const PULL_PAGE_SIZE = 200;

/**
 * Saves a whole push in one statement. Each record takes the user's next `rev`, so every device can ask for "what
 * changed since rev N". An older change never overwrites a newer one, and sending the same change twice is harmless.
 */
const UPSERT = `
  INSERT INTO records (user_id, id, kind, data, deleted, updated_at, rev)
  SELECT ?1, value ->> 'id', value ->> 'kind', value ->> 'data', value ->> 'deleted', value ->> 'updatedAt',
         (SELECT rev FROM users WHERE id = ?1) + key + 1
  FROM json_each(?2) WHERE true
  ON CONFLICT (user_id, id) DO UPDATE SET
    kind = excluded.kind, data = excluded.data, deleted = excluded.deleted, updated_at = excluded.updated_at, rev = excluded.rev
  WHERE excluded.updated_at > records.updated_at`;
const ADVANCE = "UPDATE users SET rev = rev + ?2 WHERE id = ?1";

export const syncRoutes = new Hono<AppEnv>()
  .use(requireUser)
  .use(async (c, next) => {
    const userId = c.get("user").id;
    const expected = c.req.query("userId");
    if (expected !== undefined && expected !== userId) {
      throw apiError(409, "The signed-in account changed", { code: "account_changed" });
    }
    await rateLimit(c, "RL_SYNC", `sync:user:${userId}`);
    await next();
  })

  .get("/", async (c) => {
    const { since } = parseWith(pullSchema, c.req.query());
    const rows = await getDb(c.env)
      .select()
      .from(records)
      .where(and(eq(records.userId, c.get("user").id), gt(records.rev, since)))
      .orderBy(asc(records.rev))
      .limit(PULL_PAGE_SIZE);
    const result: PullResult = {
      records: rows.map(
        (row) => ({ id: row.id, kind: row.kind, deleted: row.deleted, updatedAt: row.updatedAt, data: JSON.parse(row.data) as unknown }) as SyncRecord,
      ),
      cursor: rows.at(-1)?.rev ?? since,
      hasMore: rows.length === PULL_PAGE_SIZE,
    };
    return c.json(result);
  })

  .post("/", async (c) => {
    const { records: pushed } = await readJson(c, pushSchema);
    const now = Date.now();
    // A device whose clock runs fast must not win every later conflict, so the future is capped at now.
    const rows = pushed.map((r) => ({
      ...r,
      updatedAt: Math.min(r.updatedAt, now),
      deleted: r.deleted ? 1 : 0,
      data: JSON.stringify(r.data),
    }));
    const userId = c.get("user").id;
    try {
      await c.env.DB.batch([
        c.env.DB.prepare(UPSERT).bind(userId, JSON.stringify(rows)),
        c.env.DB.prepare(ADVANCE).bind(userId, rows.length),
      ]);
    } catch (error) {
      if (error instanceof Error && error.message.includes("fit_account_storage_limit")) {
        throw apiError(413, "This account has reached its storage limit", { code: "storage_limit" });
      }
      throw error;
    }
    return c.json({ ok: true });
  });
