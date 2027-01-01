import { and, eq, gt, gte, lt, sql } from "drizzle-orm";
import type { Db } from "../db";
import { counters } from "../db/schema";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Exact limits, because anyone may sign up. The Workers rate limiter (guards.ts) is a fast first line, but it is
 * approximate and counts per location.
 */
const LIMITS = {
  /**
   * Emails a day for the whole app. Resend's free plan stops at 100 for everything in the account, so this leaves most of
   * them to other apps. Sign-ups cannot use up what resets need.
   */
  signupEmails: { max: 20, windowMs: DAY_MS },
  resetEmails: { max: 10, windowMs: DAY_MS },
  /** Stops someone from filling another person's inbox. */
  emailsPerAccount: { max: 6, windowMs: DAY_MS },
  /** Counted for the address that was typed, whether or not it has an account, so the limit gives nothing away. */
  wrongPasswords: { max: 20, windowMs: HOUR_MS },
} as const;
export type LimitName = keyof typeof LIMITS;

const WHOLE_APP = "all";
const keyOf = (name: LimitName, who: string) => `${name}:${who}`;

/** Counts one use. False when none is left. One statement decides, so two requests cannot both take the last one. */
export async function spend(db: Db, name: LimitName, who = WHOLE_APP): Promise<boolean> {
  const { max, windowMs } = LIMITS[name];
  const now = Date.now();
  const isOver = sql`${counters.resetsAt} <= ${now}`;
  const rows = await db
    .insert(counters)
    .values({ key: keyOf(name, who), used: 1, resetsAt: now + windowMs })
    .onConflictDoUpdate({
      target: counters.key,
      set: {
        used: sql`CASE WHEN ${isOver} THEN 1 ELSE ${counters.used} + 1 END`,
        resetsAt: sql`CASE WHEN ${isOver} THEN ${now + windowMs} ELSE ${counters.resetsAt} END`,
      },
      setWhere: sql`${isOver} OR ${counters.used} < ${max}`,
    })
    .returning({ used: counters.used });
  return rows.length > 0;
}

/** Whether nothing is left, without using any. */
export async function isSpent(db: Db, name: LimitName, who = WHOLE_APP): Promise<boolean> {
  const row = await db
    .select({ used: counters.used })
    .from(counters)
    .where(and(eq(counters.key, keyOf(name, who)), gt(counters.resetsAt, Date.now()), gte(counters.used, LIMITS[name].max)))
    .get();
  return row !== undefined;
}

export const forgive = (db: Db, name: LimitName, who: string) => db.delete(counters).where(eq(counters.key, keyOf(name, who)));
export const deleteOldCounters = (db: Db) => db.delete(counters).where(lt(counters.resetsAt, Date.now()));
