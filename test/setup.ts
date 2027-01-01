import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, vi } from "vitest";
import { inbox } from "./helpers";
import { RESEND_URL } from "../worker/lib/email";

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

// Catches what the app hands to Resend, so tests read the same email a person would get. Nothing leaves the machine.
beforeEach(async () => {
  inbox.length = 0;
  await env.DB.exec("DELETE FROM counters");
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    if (String(url) !== RESEND_URL) throw new Error(`Unexpected request to ${String(url)}`);
    const mail = JSON.parse(String(init?.body)) as { to: string[]; subject: string; text: string };
    inbox.push({ to: mail.to[0]!, subject: mail.subject, text: mail.text });
    return Response.json({ id: "test" });
  });
});
