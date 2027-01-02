import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { app } from "../worker/app";
import { sha256Hex } from "../worker/lib/crypto";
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

  it.each([0, 1])("binds the confirmed password to sign-up link %i", async (winner) => {
    const email = newEmail();
    const passwords = ["first password", "second password"];
    await signup(email, passwords[0]);
    const first = await tokenFor(email, "verify");
    await signup(email, passwords[1]);
    await vi.waitFor(() => expect(inbox.filter((m) => m.to === email)).toHaveLength(2));
    const tokens = [first, await tokenFor(email, "verify")];
    expect((await api("POST", "/auth/verify", { body: { token: tokens[winner] } })).status).toBe(200);
    expect((await api("POST", "/auth/verify", { body: { token: tokens[1 - winner] } })).status).toBe(400);
    expect((await login(email, passwords[1 - winner])).status).toBe(401);
    expect((await login(email, passwords[winner])).status).toBe(200);
  });

  it("needs a newly issued link when an old confirmation lacks its original password", async () => {
    const email = newEmail();
    await signup(email);
    const old = await tokenFor(email, "verify");
    await env.DB.prepare("UPDATE email_tokens SET password_hash = NULL WHERE id = ?").bind(await sha256Hex(old)).run();
    expect((await api("POST", "/auth/verify", { body: { token: old } })).status).toBe(400);
    await signup(email);
    await vi.waitFor(() => expect(inbox.filter((m) => m.to === email)).toHaveLength(2));
    expect((await api("POST", "/auth/verify", { body: { token: await tokenFor(email, "verify") } })).status).toBe(200);
  });

  it.each(["legacy", "competing sign-ups"])("lets an installed app recover an unconfirmed account with %s", async (scenario) => {
    const email = newEmail();
    await signup(email);
    const original = await tokenFor(email, "verify");
    if (scenario === "legacy") {
      await env.DB.prepare("UPDATE email_tokens SET password_hash = NULL WHERE id = ?").bind(await sha256Hex(original)).run();
    } else {
      await signup(email, "some other password");
      await vi.waitFor(() => expect(inbox.filter((m) => m.to === email)).toHaveLength(2));
    }
    const resend = await api("POST", "/auth/verify/resend", { body: { email } });
    expect(resend.status).toBe(202);
    const recovery = await tokenFor(email, "reset");
    expect((await api("POST", "/auth/reset", { body: { token: recovery, password: "the owner's new password" } })).status).toBe(200);
    expect((await login(email, "the owner's new password")).status).toBe(200);
    expect((await api("POST", "/auth/verify", { body: { token: original } })).status).toBe(400);
  });

  it("can reissue an expired verification link for an installed app after cleanup", async () => {
    const email = newEmail();
    await signup(email);
    const expired = await tokenFor(email, "verify");
    const now = Date.now();
    await env.DB.prepare("UPDATE email_tokens SET created_at = ?, expires_at = ? WHERE id = ?")
      .bind(now - 2 * 86_400_000, now - 86_400_000, await sha256Hex(expired)).run();
    await signup(newEmail());
    expect((await api("POST", "/auth/verify/resend", { body: { email } })).status).toBe(202);
    await vi.waitFor(() => expect(inbox.filter((m) => m.to === email)).toHaveLength(2));
    expect((await api("POST", "/auth/verify", { body: { token: await tokenFor(email, "verify") } })).status).toBe(200);
    expect((await login(email)).status).toBe(200);
  });

  it("renews an old unconfirmed account before the expired-account cleanup", async () => {
    const email = newEmail();
    await signup(email);
    await tokenFor(email, "verify");
    await env.DB.prepare("UPDATE users SET created_at = 1 WHERE email = ?").bind(email).run();
    await env.DB.prepare("UPDATE email_tokens SET created_at = 1, expires_at = 1 WHERE user_id = (SELECT id FROM users WHERE email = ?)").bind(email).run();
    expect((await signup(email)).status).toBe(202);
    await vi.waitFor(() => expect(inbox.filter((m) => m.to === email)).toHaveLength(2));
    expect((await api("POST", "/auth/verify", { body: { token: await tokenFor(email, "verify") } })).status).toBe(200);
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

  it.each([
    ["/auth/verify/resend", "signupEmails", "signupEmailsPerNetwork"],
    ["/auth/forgot", "resetEmails", "resetEmailsPerNetwork"],
  ])("does not spend daily email allowance for %s once the hourly cap is reached", async (path, budget, networkBudget) => {
    const isReset = path === "/auth/forgot";
    const email = isReset ? (await member()).email : newEmail();
    if (!isReset) await signup(email);
    for (let i = 0; i < 3; i++) expect((await api("POST", path, { body: { email } })).status).toBe(202);
    const headers = { "cf-connecting-ip": "203.0.113.41" };
    expect((await api("POST", path, { body: { email }, headers })).status).toBe(202);
    expect(await env.DB.prepare("SELECT used FROM counters WHERE key = ?").bind(`${budget}:all`).first("used")).toBe(3);
    expect(await env.DB.prepare("SELECT used FROM counters WHERE key = ?").bind(`${networkBudget}:${await sha256Hex("network:203.0.113.41")}`).first("used")).toBeNull();
  });

  it("stores only a hash of the network in email counters", async () => {
    const email = newEmail();
    const headers = { "cf-connecting-ip": "203.0.113.77" };
    expect((await api("POST", "/auth/signup", { body: { email, password: PASSWORD, code: CODE }, headers })).status).toBe(202);
    const { results } = await env.DB.prepare("SELECT key FROM counters").all<{ key: string }>();
    expect(results.map(({ key }) => key)).toContain(`signupEmailsPerNetwork:${await sha256Hex("network:203.0.113.77")}`);
    expect(JSON.stringify(results)).not.toContain("203.0.113.77");
  });

  it("shares the verification network cap across sign-ups and resends and isolates reset allowance", async () => {
    const { email } = await member();
    await useUp(`signupEmailsPerNetwork:${await sha256Hex("network:2001:db8:0:0")}`, 5);
    const headers = { "cf-connecting-ip": "2001:db8::42" };
    expect((await api("POST", "/auth/signup", { body: { email: newEmail(), password: PASSWORD, code: CODE }, headers })).status).toBe(429);
    expect((await api("POST", "/auth/verify/resend", { body: { email: newEmail() }, headers })).status).toBe(429);
    expect((await api("POST", "/auth/forgot", { body: { email }, headers })).status).toBe(202);
    expect(await tokenFor(email, "reset")).toBeTruthy();
    await useUp(`resetEmailsPerNetwork:${await sha256Hex("network:2001:db8:0:0")}`, 3);
    expect((await api("POST", "/auth/forgot", { body: { email: newEmail() }, headers })).status).toBe(429);
    expect((await signup(newEmail())).status).toBe(202);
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

  it("counts wrong passwords across networks and clears both limits on reset", async () => {
    const { email } = await member();
    const address = await sha256Hex(email);
    const overall = `wrongPasswordsPerAddress:${address}`;
    const network = `wrongPasswords:${address}:${await sha256Hex("network:203.0.113.84")}`;
    await useUp(overall, 99);
    const headers = { "cf-connecting-ip": "203.0.113.84" };
    expect((await api("POST", "/auth/login", { body: { email, password: "guess" }, headers })).status).toBe(401);
    expect((await login(email)).status).toBe(429);
    await useUp(network, 20);
    await api("POST", "/auth/forgot", { body: { email } });
    expect((await api("POST", "/auth/reset", { body: { token: await tokenFor(email, "reset"), password: "a brand new password" } })).status).toBe(200);
    expect((await api("POST", "/auth/login", { body: { email, password: "a brand new password" }, headers })).status).toBe(200);
    expect(await env.DB.prepare("SELECT key FROM counters WHERE key IN (?, ?)").bind(overall, network).first()).toBeNull();
  });

  it("locks an address only on the network with too many wrong guesses and clears it after reset", async () => {
    const { email } = await member();
    const stranger = newEmail();
    const headers = { "cf-connecting-ip": "2001:db8::41" };
    const onNetwork = (email: string, password = PASSWORD) => api("POST", "/auth/login", { body: { email, password }, headers });
    for (const address of [email, stranger]) {
      expect((await onNetwork(address, "guess")).status).toBe(401);
      const key = `wrongPasswords:${await sha256Hex(address)}:${await sha256Hex("network:2001:db8:0:0")}`;
      expect(await env.DB.prepare("SELECT used FROM counters WHERE key = ?").bind(key).first("used")).toBe(1);
      await useUp(key, 20);
    }

    const [known, unknown] = [await onNetwork(email), await onNetwork(stranger)];
    expect(known.status).toBe(429);
    expect(unknown.body).toEqual(known.body);
    expect((await login(email)).status).toBe(200);

    await api("POST", "/auth/forgot", { body: { email } });
    expect((await api("POST", "/auth/reset", { body: { token: await tokenFor(email, "reset"), password: "a brand new password" } })).status).toBe(200);
    expect((await onNetwork(email, "a brand new password")).status).toBe(200);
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
  it("rejects account actions from a tab whose cookie now belongs to someone else", async () => {
    const first = await member();
    const { cookie } = await member();
    const { id } = (await api("GET", "/auth/me", { cookie: first.cookie })).body.user;
    for (const action of ["logout", "delete-account"]) {
      const result = await api("POST", `/auth/${action}?userId=${id}`, { cookie, body: { password: PASSWORD } });
      expect([result.status, result.body.code]).toEqual([409, "account_changed"]);
      expect(result.headers.get("set-cookie")).toBeNull();
    }
    expect((await api("GET", "/auth/me", { cookie })).status).toBe(200);
  });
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

  it("logs the database error category without query parameters", async () => {
    const email = newEmail();
    const testHash = "fixture-password-hash";
    const error = new Error(`Failed query: INSERT INTO users; params: ${email}, ${testHash}`, {
      cause: new Error("D1_ERROR: SQLITE_CONSTRAINT"),
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const res = await app.request(`${ORIGIN}/api/auth/signup`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json", "cf-connecting-ip": "203.0.113.209" },
        body: JSON.stringify({ email, password: PASSWORD, code: CODE }),
      }, { ...env, DB: { prepare: () => { throw error; } } as unknown as D1Database });
      expect(res.status).toBe(500);
      expect(log).toHaveBeenCalledTimes(1);
      const logged = String(log.mock.calls[0]![0]);
      expect(logged).toContain("SQLITE_CONSTRAINT");
      expect(logged).not.toContain(email);
      expect(logged).not.toContain(testHash);
    } finally {
      log.mockRestore();
    }
  });

  it("never caches answers and answers unknown paths with JSON", async () => {
    const res = await api("GET", "/nope");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.body.code).toBe("not_found");
    expect(ORIGIN).toMatch(/^https/);
  });
});
