import { and, eq, gt, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { Db } from "../db";
import { emailTokens, users } from "../db/schema";
import { randomToken, sha256Hex } from "./crypto";
import { spendIf, spent } from "./limits";

export type TokenPurpose = (typeof emailTokens.$inferSelect)["purpose"];

const HOUR_MS = 3_600_000;
export const TOKEN_TTL_MS: Record<TokenPurpose, number> = { verify: 24 * HOUR_MS, reset: HOUR_MS };
export const MAX_EMAILS_PER_HOUR = 3;
export const emailBudget = (purpose: TokenPurpose) => purpose === "verify" ? "signupEmails" : "resetEmails";
export const networkBudget = (purpose: TokenPurpose) => purpose === "verify" ? "signupEmailsPerNetwork" : "resetEmailsPerNetwork";

/** Reserve a link and all of its email allowance together. An hourly refusal uses none of the daily allowance. */
export async function issueToken(db: Db, userId: string, purpose: TokenPurpose, network: string | null, passwordHash: string | null = null): Promise<string | null> {
  const token = randomToken();
  const id = await sha256Hex(token);
  const now = Date.now();
  const mine = and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, purpose));
  const recent = db.select({ n: sql`count(*)` }).from(emailTokens).where(and(mine, gt(emailTokens.createdAt, now - HOUR_MS)));
  const budgets = network === null ? [] : [
    { name: "emailsPerAccount", who: userId },
    { name: networkBudget(purpose), who: network },
    { name: emailBudget(purpose), who: undefined },
  ] as const;

  const issue = db.insert(emailTokens).select(sql`
    SELECT ${id}, ${userId}, ${purpose}, ${now + TOKEN_TTL_MS[purpose]}, NULL, ${now}, ${passwordHash}
    FROM ${users}
    WHERE ${and(
      eq(users.id, userId),
      purpose === "verify" ? isNull(users.emailVerifiedAt) : isNotNull(users.emailVerifiedAt),
      sql`${recent} < ${MAX_EMAILS_PER_HOUR}`,
      ...budgets.map(({ name, who }) => sql`NOT ${spent(db, name, who, now)}`),
    )}
  `).returning({ id: emailTokens.id });
  const issued = sql`exists ${db.select({ id: emailTokens.id }).from(emailTokens).where(eq(emailTokens.id, id))}`;
  const expireResetLinks = db.update(emailTokens).set({ usedAt: now })
    .where(and(mine, eq(emailTokens.purpose, "reset"), ne(emailTokens.id, id), isNull(emailTokens.usedAt), issued));
  const [rows] = await db.batch([
    issue,
    ...budgets.map(({ name, who }) => spendIf(db, name, who, issued, now)),
    expireResetLinks,
  ]);
  return rows.length ? token : null;
}

/** First valid confirmation wins. An earlier link without a bound password cannot confirm an account. */
export async function confirmEmail(db: Db, token: string): Promise<boolean> {
  const now = Date.now();
  const link = and(
    eq(emailTokens.id, await sha256Hex(token)), eq(emailTokens.purpose, "verify"), isNull(emailTokens.usedAt),
    gt(emailTokens.expiresAt, now), isNotNull(emailTokens.passwordHash),
  );
  const owner = db.select({ id: emailTokens.userId }).from(emailTokens).where(link);
  const password = db.select({ hash: emailTokens.passwordHash }).from(emailTokens).where(link);
  const [confirmed] = await db.update(users)
    .set({ emailVerifiedAt: now, passwordHash: sql`${password}` })
    .where(and(eq(users.id, sql`${owner}`), isNull(users.emailVerifiedAt)))
    .returning({ id: users.id });
  return confirmed !== undefined;
}

/** Spend a reset token. One UPDATE decides, so two requests can never both use it. */
export async function redeemResetToken(db: Db, token: string): Promise<string | null> {
  const now = Date.now();
  const [row] = await db
    .update(emailTokens)
    .set({ usedAt: now })
    .where(and(
      eq(emailTokens.id, await sha256Hex(token)), eq(emailTokens.purpose, "reset"),
      isNull(emailTokens.usedAt), gt(emailTokens.expiresAt, now),
    ))
    .returning({ userId: emailTokens.userId });
  return row?.userId ?? null;
}
