import { exports } from "cloudflare:workers";
import { vi } from "vitest";
import type { SyncRecord, Workout } from "@shared/schemas";

export const ORIGIN = "https://fit.test";
export const PASSWORD = "correct horse battery";
export const CODE = "letmein";

export const inbox: { to: string; subject: string; text: string }[] = [];

interface Result {
  status: number;
  // Tests read bodies loosely and assert on the values.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  headers: Headers;
  cookie: string | null;
}

const randomIp = () => `10.${crypto.getRandomValues(new Uint8Array(3)).join(".")}`;

export async function api(
  method: string,
  path: string,
  opts: { body?: unknown; cookie?: string | null; headers?: Record<string, string> } = {},
): Promise<Result> {
  const headers = new Headers({ origin: ORIGIN, "cf-connecting-ip": randomIp(), ...opts.headers });
  if (opts.cookie) headers.set("cookie", opts.cookie);
  if (opts.body !== undefined && !headers.has("content-type")) headers.set("content-type", "application/json");
  const body = opts.body === undefined ? undefined : JSON.stringify(opts.body);
  const res = await exports.default.fetch(new Request(`${ORIGIN}/api${path}`, { method, headers, body }));
  const cookie = /__Host-fit_session=[^;]+/.exec(res.headers.get("set-cookie") ?? "")?.[0] ?? null;
  return { status: res.status, body: await res.json(), headers: res.headers, cookie };
}

let counter = 0;
export const newEmail = () => `person${Date.now()}-${counter++}@example.com`;

/** The token in the latest email to this address. */
export async function tokenFor(email: string, path: "verify" | "reset"): Promise<string> {
  return vi.waitFor(() => {
    const mail = inbox.findLast((m) => m.to === email && m.text.includes(`/${path}#`));
    const token = mail && new RegExp(`/${path}#(\\S+)`).exec(mail.text)?.[1];
    if (!token) throw new Error(`no ${path} email for ${email}`);
    return token;
  });
}

export const signup = (email: string, password = PASSWORD, code = CODE) =>
  api("POST", "/auth/signup", { body: { email, password, code } });
export const login = (email: string, password = PASSWORD) => api("POST", "/auth/login", { body: { email, password } });

/** A confirmed, signed-in person. */
export async function member(): Promise<{ email: string; cookie: string }> {
  const email = newEmail();
  await signup(email);
  await api("POST", "/auth/verify", { body: { token: await tokenFor(email, "verify") } });
  const { cookie } = await login(email);
  if (!cookie) throw new Error("login failed");
  return { email, cookie };
}

export function workout(overrides: Partial<Workout> = {}): Workout {
  return { name: "Push", startedAt: 1_000, finishedAt: 2_000, routineId: null, notes: "", entries: [], ...overrides };
}

export function record(id: string, updatedAt: number, data: Workout = workout()): SyncRecord {
  return { id, kind: "workout", deleted: false, updatedAt, data };
}
