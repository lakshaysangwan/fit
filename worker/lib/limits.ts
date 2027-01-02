import { and, eq, gt, gte, lt, or, sql, type SQL } from "drizzle-orm";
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
  signupEmailsPerNetwork: { max: 5, windowMs: DAY_MS },
  resetEmailsPerNetwork: { max: 3, windowMs: DAY_MS },
  /** Counted for the address and the network, even when the account does not exist. */
  wrongPasswords: { max: 20, windowMs: HOUR_MS },
  wrongPasswordsPerAddress: { max: 100, windowMs: HOUR_MS },
} as const;
export type LimitName = keyof typeof LIMITS;

const WHOLE_APP = "all";
const keyOf = (name: LimitName, who: string) => `${name}:${who}`;

/** Builds a counter update that can also be included in an atomic batch. */
export function spendIf(db: Db, name: LimitName, who = WHOLE_APP, when = sql`true`, now = Date.now()) {
  const { max, windowMs } = LIMITS[name];
  const isOver = sql`${counters.resetsAt} <= ${now}`;
  return db
    .insert(counters)
    .select(sql`SELECT ${keyOf(name, who)}, 1, ${now + windowMs} WHERE ${when}`)
    .onConflictDoUpdate({
      target: counters.key,
      set: {
        used: sql`CASE WHEN ${isOver} THEN 1 ELSE ${counters.used} + 1 END`,
        resetsAt: sql`CASE WHEN ${isOver} THEN ${now + windowMs} ELSE ${counters.resetsAt} END`,
      },
      setWhere: sql`${isOver} OR ${counters.used} < ${max}`,
    })
    .returning({ used: counters.used });
}

export function spent(db: Db, name: LimitName, who = WHOLE_APP, now = Date.now()): SQL {
  const entry = db.select({ used: counters.used }).from(counters)
    .where(and(eq(counters.key, keyOf(name, who)), gt(counters.resetsAt, now), gte(counters.used, LIMITS[name].max)));
  return sql`exists ${entry}`;
}

export async function isSpent(db: Db, name: LimitName, who = WHOLE_APP): Promise<boolean> {
  const row = await db.get<{ spent: number }>(sql`SELECT ${spent(db, name, who)} AS spent`);
  return row?.spent === 1;
}

/** The prefix is a hexadecimal email hash. Reset clears the account's failures across networks. */
export function forgivePasswords(db: Db, addressHash: string) {
  const prefix = keyOf("wrongPasswords", addressHash);
  return db.delete(counters).where(or(
    eq(counters.key, keyOf("wrongPasswordsPerAddress", addressHash)),
    and(gte(counters.key, prefix + ":"), lt(counters.key, prefix + ";")),
  ));
}
export const deleteOldCounters = (db: Db) => db.delete(counters).where(lt(counters.resetsAt, Date.now()));
