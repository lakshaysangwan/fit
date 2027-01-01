import { and, count, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "../db";
import { emailTokens } from "../db/schema";
import { randomToken, sha256Hex } from "./crypto";

export type TokenPurpose = (typeof emailTokens.$inferSelect)["purpose"];

const HOUR_MS = 3_600_000;
export const TOKEN_TTL_MS: Record<TokenPurpose, number> = { verify: 24 * HOUR_MS, reset: HOUR_MS };
/** Stops someone else from filling a person's inbox. */
export const MAX_EMAILS_PER_HOUR = 3;

/** A fresh link token that replaces any earlier one, or null when this account has had its emails for the hour. */
export async function issueToken(db: Db, userId: string, purpose: TokenPurpose): Promise<string | null> {
  const now = Date.now();
  const mine = and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, purpose));
  const recent = await db
    .select({ n: count() })
    .from(emailTokens)
    .where(and(mine, gt(emailTokens.createdAt, now - HOUR_MS)))
    .get();
  if ((recent?.n ?? 0) >= MAX_EMAILS_PER_HOUR) return null;
  const token = randomToken();
  await db.batch([
    db.update(emailTokens).set({ usedAt: now }).where(and(mine, isNull(emailTokens.usedAt))),
    db.insert(emailTokens).values({ id: await sha256Hex(token), userId, purpose, expiresAt: now + TOKEN_TTL_MS[purpose], createdAt: now }),
  ]);
  return token;
}

/** Spend a token. One UPDATE decides, so two requests can never both use it. Returns the account it belongs to. */
export async function redeemToken(db: Db, token: string, purpose: TokenPurpose): Promise<string | null> {
  const now = Date.now();
  const [row] = await db
    .update(emailTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(emailTokens.id, await sha256Hex(token)),
        eq(emailTokens.purpose, purpose),
        isNull(emailTokens.usedAt),
        gt(emailTokens.expiresAt, now),
      ),
    )
    .returning({ userId: emailTokens.userId });
  return row?.userId ?? null;
}
