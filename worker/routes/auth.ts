import { and, eq, isNotNull, isNull, lt } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { deleteAccountSchema, emailSchema, loginSchema, resetSchema, signupSchema, verifySchema } from "@shared/schemas";
import { getDb, type Db } from "../db";
import { emailTokens, sessions, users } from "../db/schema";
import { emails, requireEmailSetup, sendLater, sendsEmail } from "../lib/email";
import { sha256Hex } from "../lib/crypto";
import { limitByEmail, limitByIp, tooMany } from "../lib/guards";
import { apiError, readJson } from "../lib/http";
import { deleteOldCounters, forgive, isSpent, spend, type LimitName } from "../lib/limits";
import { hashPassword, verifyNothing, verifyPassword } from "../lib/password";
import { createSession, endSession, publicUser, requireUser } from "../lib/session";
import { issueToken, redeemToken } from "../lib/tokens";
import type { AppEnv } from "../types";

const BAD_LOGIN = "Email or password is incorrect";
const EMAIL_TAKEN = "You already have an account with this email. Sign in instead.";
const TOO_MANY_PASSWORDS = "Too many wrong passwords for this address. Wait an hour, or choose Forgot password to set a new one.";
/** One answer for unknown, used and expired links alike. */
const BAD_LINK = "This link has expired or was already used.";
/** Unconfirmed accounts hold no training data, so they are cleared out after a week. */
const UNVERIFIED_TTL_MS = 7 * 86_400_000;
const HOUR_SECONDS = 3_600;

/** For resends and resets this is checked before looking for the account, so the answer is the same whether or not there is one. */
async function requireBudget(env: Env, budget: LimitName): Promise<void> {
  if (!sendsEmail(env) || !(await isSpent(getDb(env), budget))) return;
  console.warn(JSON.stringify({ event: "daily_limit_reached", budget }));
  throw apiError(503, "We have sent all the emails we can for today. Try again tomorrow.");
}

/** Counts an email against what this account and the whole app may get today. False means: do not send it. */
async function mayEmail(env: Env, userId: string, budget: LimitName): Promise<boolean> {
  if (!sendsEmail(env)) return true;
  const db = getDb(env);
  return (await spend(db, "emailsPerAccount", userId)) && (await spend(db, budget));
}

/** Clears expired rows when someone signs up, which saves having a scheduled job. Each delete uses an index. */
async function deleteExpired(db: Db): Promise<void> {
  const now = Date.now();
  await db.batch([
    db.delete(sessions).where(lt(sessions.expiresAt, now)),
    db.delete(emailTokens).where(lt(emailTokens.expiresAt, now - 3_600_000)),
    db.delete(users).where(and(isNull(users.emailVerifiedAt), lt(users.createdAt, now - UNVERIFIED_TTL_MS))),
    deleteOldCounters(db),
  ]);
}

async function isConfirmed(db: Db, email: string): Promise<boolean> {
  const owner = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, email), isNotNull(users.emailVerifiedAt)))
    .get();
  return owner !== undefined;
}

/**
 * Creates the account, or for one that was never confirmed replaces its password. Undefined when the address is in use,
 * also when it was confirmed only a moment ago: that account stays as it is.
 */
async function claimEmail(db: Db, email: string, passwordHash: string): Promise<string | undefined> {
  const [claimed] = await db
    .insert(users)
    .values({ id: crypto.randomUUID(), email, passwordHash })
    .onConflictDoUpdate({ target: users.email, set: { passwordHash }, setWhere: isNull(users.emailVerifiedAt) })
    .returning({ id: users.id });
  return claimed?.id;
}

async function sendVerifyLink(c: Context<AppEnv>, db: Db, { id, email }: { id: string; email: string }): Promise<void> {
  if (!(await mayEmail(c.env, id, "signupEmails"))) return;
  const token = await issueToken(db, id, "verify");
  if (token) sendLater(c, email, emails.verify(c.env.APP_ORIGIN, token));
}

export const authRoutes = new Hono<AppEnv>()
  /**
   * The one answer that tells whether an address has an account, so that nobody waits for an email they do not need. The
   * limits above it slow down anyone who checks a list of addresses. Login, resend and forgot do not tell.
   */
  .post("/signup", async (c) => {
    requireEmailSetup(c);
    await limitByIp(c, "signup");
    const { email, password, code } = await readJson(c, signupSchema);
    if (c.env.SIGNUP_CODE && code !== c.env.SIGNUP_CODE) {
      const error = "That invite code is not right";
      throw apiError(403, error, { fields: { code: error } });
    }
    await limitByEmail(c, "signup", email);
    const db = getDb(c.env);
    if (await isConfirmed(db, email)) throw apiError(409, EMAIL_TAKEN);
    await requireBudget(c.env, "signupEmails");
    const id = await claimEmail(db, email, await hashPassword(password));
    if (!id) throw apiError(409, EMAIL_TAKEN);
    await sendVerifyLink(c, db, { id, email });
    c.executionCtx.waitUntil(deleteExpired(db));
    return c.json({ ok: true }, 202);
  })

  .post("/verify", async (c) => {
    await limitByIp(c, "verify");
    const { token } = await readJson(c, verifySchema);
    const db = getDb(c.env);
    const userId = await redeemToken(db, token, "verify");
    if (!userId) throw apiError(400, BAD_LINK);
    // No session here: whoever opens the link still has to know the password.
    await db.update(users).set({ emailVerifiedAt: Date.now() }).where(eq(users.id, userId));
    return c.json({ ok: true });
  })

  .post("/verify/resend", async (c) => {
    requireEmailSetup(c);
    await limitByIp(c, "resend");
    const { email } = await readJson(c, emailSchema);
    await limitByEmail(c, "resend", email);
    const db = getDb(c.env);
    await requireBudget(c.env, "signupEmails");
    const user = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, email), isNull(users.emailVerifiedAt)))
      .get();
    if (user) await sendVerifyLink(c, db, { id: user.id, email });
    return c.json({ ok: true }, 202);
  })

  .post("/login", async (c) => {
    await limitByIp(c, "login");
    const { email, password } = await readJson(c, loginSchema);
    await limitByEmail(c, "login", email);
    const db = getDb(c.env);
    const address = await sha256Hex(email);
    if (await isSpent(db, "wrongPasswords", address)) throw tooMany(TOO_MANY_PASSWORDS, HOUR_SECONDS);
    const user = await db.select().from(users).where(eq(users.email, email)).get();
    const isRight = user ? await verifyPassword(password, user.passwordHash) : await verifyNothing(password);
    if (!user || !isRight) {
      await spend(db, "wrongPasswords", address);
      throw apiError(401, BAD_LOGIN);
    }
    if (user.emailVerifiedAt === null) {
      throw apiError(403, "Confirm your email first. Check your inbox for the link.", { code: "email_unverified" });
    }
    await createSession(c, user.id);
    return c.json({ user: publicUser(user) });
  })

  .post("/logout", async (c) => {
    await endSession(c);
    return c.json({ ok: true });
  })

  .post("/forgot", async (c) => {
    requireEmailSetup(c);
    await limitByIp(c, "forgot");
    const { email } = await readJson(c, emailSchema);
    await limitByEmail(c, "forgot", email);
    const db = getDb(c.env);
    await requireBudget(c.env, "resetEmails");
    const user = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, email), isNotNull(users.emailVerifiedAt)))
      .get();
    const token = user && (await mayEmail(c.env, user.id, "resetEmails")) && (await issueToken(db, user.id, "reset"));
    if (token) sendLater(c, email, emails.reset(c.env.APP_ORIGIN, token));
    return c.json({ ok: true }, 202);
  })

  /** A new password signs out every device, in case the old one had leaked. */
  .post("/reset", async (c) => {
    await limitByIp(c, "reset");
    const { token, password } = await readJson(c, resetSchema);
    const db = getDb(c.env);
    const passwordHash = await hashPassword(password);
    const userId = await redeemToken(db, token, "reset");
    if (!userId) throw apiError(400, BAD_LINK);
    const [[user]] = await db.batch([
      db.update(users).set({ passwordHash }).where(eq(users.id, userId)).returning({ email: users.email }),
      db.delete(sessions).where(eq(sessions.userId, userId)),
    ]);
    // Someone else's guesses must not keep the owner out of the account they have just proved to be theirs.
    if (user) await forgive(db, "wrongPasswords", await sha256Hex(user.email));
    return c.json({ ok: true });
  })

  .get("/me", requireUser, (c) => c.json({ user: publicUser(c.get("user")) }))

  /** Deletes the account and everything in it (the other tables cascade). */
  .post("/delete-account", requireUser, async (c) => {
    const user = c.get("user");
    const { password } = await readJson(c, deleteAccountSchema);
    await limitByEmail(c, "delete", user.email);
    if (!(await verifyPassword(password, user.passwordHash))) {
      const error = "That password is not right";
      throw apiError(403, error, { fields: { password: error } });
    }
    await endSession(c);
    await getDb(c.env).delete(users).where(eq(users.id, user.id));
    return c.json({ ok: true });
  });
