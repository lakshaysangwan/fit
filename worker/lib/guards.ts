import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv } from "../types";
import { sha256Hex } from "./crypto";
import { apiError } from "./http";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const RETRY_AFTER_SECONDS = 60;

/**
 * CSRF defence on top of SameSite=Lax cookies: a write must come from this site (Sec-Fetch-Site or Origin) and carry
 * JSON, which another site cannot send without a CORS preflight that this API never answers.
 */
export const originGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (SAFE_METHODS.has(c.req.method)) return next();
  const sameOrigin = c.req.header("sec-fetch-site") === "same-origin" || c.req.header("origin") === c.env.APP_ORIGIN;
  if (!sameOrigin) throw apiError(403, "This request did not come from the app");
  const hasBody = c.req.raw.body !== null && c.req.header("content-length") !== "0";
  if (hasBody && !c.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    throw apiError(400, "Send the request as JSON");
  }
  return next();
};

type LimiterName = "RL_AUTH" | "RL_EMAIL" | "RL_SYNC";

/** Workers rate limits are counted per location, so they slow guessing down rather than count exactly. */
export async function rateLimit(c: Context<AppEnv>, limiter: LimiterName, key: string): Promise<void> {
  const { success } = await c.env[limiter].limit({ key });
  if (success) return;
  throw tooMany("Too many attempts. Wait a minute and try again.", RETRY_AFTER_SECONDS);
}

export function tooMany(message: string, retryAfterSeconds: number) {
  const error = apiError(429, message);
  error.res?.headers.set("retry-after", String(retryAfterSeconds));
  return error;
}

/** One IPv6 connection comes with more addresses than anyone could block. They share the first four groups. */
function requestNetwork(c: Context<AppEnv>): string {
  const ip = (c.req.header("cf-connecting-ip") ?? "unknown").toLowerCase();
  if (!ip.includes(":")) return ip;
  const [before, after] = ip.split("::");
  const head = before ? before.split(":") : [];
  const tail = after ? after.split(":") : [];
  const groups = after === undefined ? head : [...head, ...Array<string>(8 - head.length - tail.length).fill("0"), ...tail];
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}

/** Cloudflare sets the address header. Counter keys receive only the hash of its network. */
export const networkHash = (c: Context<AppEnv>) => sha256Hex(`network:${requestNetwork(c)}`);

export async function limitByIp(c: Context<AppEnv>, action: string): Promise<void> {
  await rateLimit(c, "RL_AUTH", `${action}:ip:${await networkHash(c)}`);
}

/** Keyed by a hash so the address itself never sits in a limiter key. */
export async function limitByEmail(c: Context<AppEnv>, action: string, email: string): Promise<void> {
  await rateLimit(c, "RL_EMAIL", `${action}:email:${await sha256Hex(email)}`);
}
