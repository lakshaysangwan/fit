import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { api, CODE, inbox, login, member, newEmail, ORIGIN, PASSWORD, signup, tokenFor } from "./helpers";

/** Enough tries to pass a limit per minute, even when a new minute begins half-way and the count starts again. */
const triesThatPass = (limit: number) => 2 * limit + 1;

/** As if this limit had been used that many times already. */
const useUp = (key: string, used: number) =>
  env.DB.prepare("INSERT OR REPLACE INTO counters (key, used, resets_at) VALUES (?, ?, ?)").bind(key, used, Date.now() + 60_000).run();

describe("sign up and email verification", () => {
  it("keeps an account locked until the emailed link is used", async () => {
    const email = newEmail();
    expect((await signup(email)).status).toBe(202);

    const early = await login(email);
    expect(early.status).toBe(403);
    expect(early.body.code).toBe("email_unverified");
    expect(early.cookie).toBeNull();

    const verified = await api("POST", "/auth/verify", { body: { token: await tokenFor(email, "verify") } });
    expect(verified.status).toBe(200);
    expect(verified.cookie).toBeNull();

    const ok = await login(email);
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe(email);
  });

  it("accepts each link once", async () => {
    const email = newEmail();
    await signup(email);
    const token = await tokenFor(email, "verify");
    expect((await api("POST", "/auth/verify", { body: { token } })).status).toBe(200);
    expect((await api("POST", "/auth/verify", { body: { token } })).status).toBe(400);
  });

  it("rejects an expired link", async () => {
    const email = newEmail();
    await signup(email);
    const token = await tokenFor(email, "verify");
    await env.DB.prepare("UPDATE email_tokens SET expires_at = 1 WHERE user_id = (SELECT id FROM users WHERE email = ?)").bind(email).run();
    expect((await api("POST", "/auth/verify", { body: { token } })).status).toBe(400);
  });

  it("refuses a confirmed address without an email, a link or any change to the account", async () => {
    const { email } = await member();
    const count = (table: string) => env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<number>("n");
    const before = [inbox.length, await count("email_tokens"), await env.DB.prepare("SELECT * FROM counters").all().then((r) => r.results)];
    const again = await signup(` ${email.toUpperCase()} `, "a different password");
    expect([again.status, again.body.code]).toEqual([409, "email_taken"]);
    expect([inbox.length, await count("email_tokens"), await env.DB.prepare("SELECT * FROM counters").all().then((r) => r.results)]).toEqual(before);
    expect((await login(email)).status).toBe(200);
    expect((await login(email, "a different password")).status).toBe(401);
  });

  it("refuses a confirmed address also when the emails for the day have run out", async () => {
    const { email } = await member();
    await useUp("signupEmails:all", 20);
    expect((await signup(email)).status).toBe(409);
  });

  it("asks for the invite code before telling whether an address is taken", async () => {
    const { email } = await member();
    expect((await signup(email, PASSWORD, "guess")).status).toBe(403);
  });

  it("slows down checking which addresses have an account", async () => {
    const { email } = await member();
    const statuses: number[] = [];
    for (let i = 0; i < triesThatPass(5); i++) statuses.push((await signup(email)).status);
    expect(statuses[0]).toBe(409);
    expect(statuses).toContain(429);
  });

  it("lets the latest sign-up win while an address is unconfirmed", async () => {
    const email = newEmail();
    await signup(email, "first password");
    const firstToken = await tokenFor(email, "verify");
    await signup(email, "second password");
    await vi.waitFor(() => expect(inbox.filter((m) => m.to === email)).toHaveLength(2));
    expect((await api("POST", "/auth/verify", { body: { token: firstToken } })).status).toBe(400);
    await api("POST", "/auth/verify", { body: { token: await tokenFor(email, "verify") } });
    expect((await login(email, "first password")).status).toBe(401);
    expect((await login(email, "second password")).status).toBe(200);
  });

  it("needs the invite code when one is set", async () => {
    const email = newEmail();
    const res = await signup(email, PASSWORD, "guess");
    expect(res.status).toBe(403);
    expect(res.body.fields.code).toBeTruthy();
    expect(await env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first()).toBeNull();
    expect((await api("GET", "/config")).body).toEqual({ signupCodeRequired: true });
  });

  it.each([
    ["short password", { email: "a@example.com", password: "short", code: CODE }],
    ["bad email", { email: "nope", password: PASSWORD, code: CODE }],
    ["missing fields", {}],
  ])("rejects a %s", async (_name, body) => {
    expect((await api("POST", "/auth/signup", { body })).status).toBe(400);
  });

  it("sends at most three links an hour", async () => {
    const email = newEmail();
    await signup(email);
    for (let i = 0; i < 4; i++) await api("POST", "/auth/verify/resend", { body: { email } });
    await vi.waitFor(() => expect(inbox.filter((m) => m.to === email)).toHaveLength(3));
  });

  it("does not let strangers fill an inbox by signing up with an unconfirmed address", async () => {
    const email = newEmail();
    await signup(email);
    await tokenFor(email, "verify");
    const owner = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first<string>("id");
    await useUp(`emailsPerAccount:${owner}`, 5);
    const before = inbox.length;
    for (let i = 0; i < 3; i++) expect((await signup(email)).status).toBe(202);
    await vi.waitFor(() => expect(inbox.length - before).toBe(1));
  });

  it("stops sign-ups for the day when the emails run out, and keeps password resets working", async () => {
    const { email } = await member();
    await useUp("signupEmails:all", 20);
    const res = await signup(newEmail());
    expect([res.status, res.body.code]).toEqual([503, "unavailable"]);
    expect((await api("POST", "/auth/verify/resend", { body: { email } })).status).toBe(503);
    expect((await api("POST", "/auth/forgot", { body: { email } })).status).toBe(202);
    expect(await tokenFor(email, "reset")).toBeTruthy();
    await env.DB.exec("UPDATE counters SET resets_at = 1");
    expect((await signup(newEmail())).status).toBe(202);
  });

  it("says the same about a spent reset budget for known and unknown addresses", async () => {
    const { email } = await member();
    await useUp("resetEmails:all", 10);
    const known = await api("POST", "/auth/forgot", { body: { email } });
    const unknown = await api("POST", "/auth/forgot", { body: { email: newEmail() } });
    expect(known.status).toBe(503);
    expect(unknown.body).toEqual(known.body);
  });
});

describe("login", () => {
  it("does not say whether the email or the password was wrong", async () => {
    const { email } = await member();
    const wrongPassword = await login(email, "not the password");
    const unknownEmail = await login(newEmail());
    expect(wrongPassword.status).toBe(401);
    expect([unknownEmail.status, unknownEmail.body]).toEqual([wrongPassword.status, wrongPassword.body]);
  });

  it("treats the email as case-insensitive", async () => {
    const { email } = await member();
    expect((await login(` ${email.toUpperCase()} `)).status).toBe(200);
  });

  it("slows down password guessing", async () => {
    const email = newEmail();
    const statuses: number[] = [];
    for (let i = 0; i < triesThatPass(5); i++) statuses.push((await login(email, "guess")).status);
    expect(statuses[0]).toBe(401);
    expect(statuses).toContain(429);
  });

  it("locks an address after 20 wrong passwords an hour, account or not, until the password is reset", async () => {
    const { email } = await member();
    const stranger = newEmail();
    for (const address of [email, stranger]) {
      await login(address, "guess");
      await env.DB.prepare("UPDATE counters SET used = 20 WHERE key LIKE 'wrongPasswords:%'").run();
    }
    const [known, unknown] = [await login(email), await login(stranger)];
    expect(known.status).toBe(429);
    expect(unknown.body).toEqual(known.body);

    await api("POST", "/auth/forgot", { body: { email } });
    await api("POST", "/auth/reset", { body: { token: await tokenFor(email, "reset"), password: "a brand new password" } });
    expect((await login(email, "a brand new password")).status).toBe(200);
  });

  it("treats the many addresses of one IPv6 connection as one", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < triesThatPass(10); i++) {
      const headers = { "cf-connecting-ip": `2001:db8:1:2:${i + 1}::1` };
      statuses.push((await api("POST", "/auth/login", { body: { email: newEmail(), password: "guess" }, headers })).status);
    }
    expect(statuses[0]).toBe(401);
    expect(statuses).toContain(429);
  });

  it("sets a cookie scripts cannot read and stores neither the password nor the token", async () => {
    const { email } = await member();
    const res = await login(email);
    const setCookie = res.headers.get("set-cookie")!;
    for (const part of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) expect(setCookie).toContain(part);
    const token = res.cookie!.split("=")[1]!;
    const dump = JSON.stringify([
      (await env.DB.prepare("SELECT * FROM users").all()).results,
      (await env.DB.prepare("SELECT * FROM sessions").all()).results,
    ]);
    expect(dump).not.toContain(PASSWORD);
    expect(dump).not.toContain(token);
  });

  it("ends the session on logout", async () => {
    const { cookie } = await member();
    expect((await api("GET", "/auth/me", { cookie })).status).toBe(200);
    await api("POST", "/auth/logout", { cookie });
    expect((await api("GET", "/auth/me", { cookie })).status).toBe(401);
  });
});

describe("password reset", () => {
  it("changes the password and signs out every device", async () => {
    const { email, cookie } = await member();
    expect((await api("POST", "/auth/forgot", { body: { email } })).status).toBe(202);
    const token = await tokenFor(email, "reset");
    expect((await api("POST", "/auth/reset", { body: { token, password: "a brand new password" } })).status).toBe(200);
    expect((await api("GET", "/auth/me", { cookie })).status).toBe(401);
    expect((await login(email)).status).toBe(401);
    expect((await login(email, "a brand new password")).status).toBe(200);
  });

  it("says the same for an unknown address and sends nothing", async () => {
    const email = newEmail();
    const res = await api("POST", "/auth/forgot", { body: { email } });
    expect([res.status, res.body]).toEqual([202, { ok: true }]);
    expect(inbox).toHaveLength(0);
  });

  it("does not accept a verification link as a reset link", async () => {
    const email = newEmail();
    await signup(email);
    const token = await tokenFor(email, "verify");
    expect((await api("POST", "/auth/reset", { body: { token, password: "a brand new password" } })).status).toBe(400);
  });
});

describe("deleting an account", () => {
  it("needs the password, then removes everything", async () => {
    const { email, cookie } = await member();
    await api("POST", "/sync", {
      cookie,
      body: { records: [{ id: "s", kind: "settings", deleted: false, updatedAt: 1, data: { weightUnit: "kg", distanceUnit: "km", restS: 90 } }] },
    });
    const { id } = (await api("GET", "/auth/me", { cookie })).body.user;
    expect((await api("POST", "/auth/delete-account", { cookie, body: { password: "wrong one" } })).status).toBe(403);
    expect((await api("POST", "/auth/delete-account", { cookie, body: { password: PASSWORD } })).status).toBe(200);
    for (const table of ["sessions", "email_tokens", "records"]) {
      expect(await env.DB.prepare(`SELECT 1 FROM ${table} WHERE user_id = ?`).bind(id).first()).toBeNull();
    }
    expect((await login(email)).status).toBe(401);
  });
});

describe("request guards", () => {
  it.each([
    ["another site", { origin: "https://evil.test" }],
    ["a form post", { "content-type": "text/plain" }],
  ])("blocks %s", async (_name, headers) => {
    const res = await api("POST", "/auth/login", { body: { email: "a@example.com", password: "x" }, headers });
    expect([400, 403]).toContain(res.status);
    expect(res.body.error).toMatch(/app|JSON/);
  });

  it("never caches answers and answers unknown paths with JSON", async () => {
    const res = await api("GET", "/nope");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.body.code).toBe("not_found");
    expect(ORIGIN).toMatch(/^https/);
  });
});
