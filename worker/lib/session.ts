import { and, eq, gt } from "drizzle-orm";
import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { User } from "@shared/schemas";
import { getDb } from "../db";
import { sessions, users } from "../db/schema";
import type { AppEnv, UserRow } from "../types";
import { randomToken, sha256Hex } from "./crypto";
import { apiError } from "./http";

const DAY_MS = 86_400_000;
/** Long enough that a break from training does not sign anyone out; every month of use renews it. */
export const SESSION_TTL_MS = 90 * DAY_MS;
const RENEW_WHEN_LEFT_MS = 60 * DAY_MS;

const isDevelopment = (c: Context<AppEnv>) => c.env.ENVIRONMENT === "development";

/** `__Host-` makes browsers insist on Secure, Path=/ and no Domain. Local http cannot use it. */
const cookieName = (c: Context<AppEnv>) => (isDevelopment(c) ? "fit_session" : "__Host-fit_session");
/** Only whether there is one. What it is worth is checked when data is asked for. */
export const hasSessionCookie = (request: Request) => /(?:^|;\s*)(?:__Host-)?fit_session=[^;]/.test(request.headers.get("cookie") ?? "");
const cookieOptions = (c: Context<AppEnv>) =>
  ({ httpOnly: true, sameSite: "Lax", path: "/", secure: !isDevelopment(c) }) as const;

function writeCookie(c: Context<AppEnv>, token: string): void {
  setCookie(c, cookieName(c), token, { ...cookieOptions(c), maxAge: SESSION_TTL_MS / 1000 });
}

export async function createSession(c: Context<AppEnv>, userId: string): Promise<void> {
  const token = randomToken();
  await getDb(c.env)
    .insert(sessions)
    .values({ id: await sha256Hex(token), userId, expiresAt: Date.now() + SESSION_TTL_MS });
  writeCookie(c, token);
}

export async function endSession(c: Context<AppEnv>): Promise<void> {
  if (c.req.query("userId") !== undefined) await readSession(c, false);
  const token = getCookie(c, cookieName(c));
  if (token) await getDb(c.env).delete(sessions).where(eq(sessions.id, await sha256Hex(token)));
  deleteCookie(c, cookieName(c), cookieOptions(c));
}

async function readSession(c: Context<AppEnv>, renew = true): Promise<UserRow | null> {
  const token = getCookie(c, cookieName(c));
  if (!token) return null;
  const db = getDb(c.env);
  const now = Date.now();
  const id = await sha256Hex(token);
  const row = await db
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now)))
    .get();
  if (!row) return null;
  const expected = c.req.query("userId");
  if (expected !== undefined && expected !== row.user.id) {
    throw apiError(409, "The signed-in account changed", { code: "account_changed" });
  }
  if (renew && row.expiresAt - now < RENEW_WHEN_LEFT_MS) {
    await db.update(sessions).set({ expiresAt: now + SESSION_TTL_MS }).where(eq(sessions.id, id));
    writeCookie(c, token);
  }
  return row.user;
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = await readSession(c);
  if (!user) throw apiError(401, "Sign in to continue");
  c.set("user", user);
  await next();
};

export function publicUser(user: UserRow): User {
  return { id: user.id, email: user.email };
}
