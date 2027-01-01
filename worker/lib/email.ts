import type { Context } from "hono";
import { APP_NAME } from "@shared/app";
import type { AppEnv } from "../types";
import { apiError } from "./http";

export const RESEND_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 8_000;

interface Email {
  subject: string;
  intro: string;
  action: { label: string; url: string };
  outro: string;
}

/** Tokens go after `#`, which browsers never send to a server, so they cannot end up in logs. */
export const emails = {
  verify: (origin: string, token: string): Email => ({
    subject: `Confirm your email for ${APP_NAME}`,
    intro: `Confirm this address to start using ${APP_NAME}.`,
    action: { label: "Confirm email", url: `${origin}/verify#${token}` },
    outro: "The link works for 24 hours. If you did not sign up, ignore this email.",
  }),
  reset: (origin: string, token: string): Email => ({
    subject: `Reset your ${APP_NAME} password`,
    intro: "Choose a new password with the link below.",
    action: { label: "Choose a new password", url: `${origin}/reset#${token}` },
    outro: "The link works for 1 hour. If you did not ask for it, ignore this email and your password stays the same.",
  }),
  alreadyRegistered: (origin: string): Email => ({
    subject: `You already have a ${APP_NAME} account`,
    intro: "Someone tried to sign up with this address, which already has an account.",
    action: { label: "Sign in", url: `${origin}/login` },
    outro: "If you forgot your password, choose Forgot password on the sign-in page. If this was not you, ignore this email.",
  }),
};

function render({ intro, action, outro }: Email) {
  const button = `display:inline-block;background:#0e6b45;color:#ffffff;padding:12px 24px;border-radius:24px;text-decoration:none;font-weight:600`;
  return {
    text: `${intro}\n\n${action.label}: ${action.url}\n\n${outro}\n`,
    html: `<div style="font-family:Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;color:#171d19;max-width:480px"><p>${intro}</p><p><a href="${action.url}" style="${button}">${action.label}</a></p><p style="color:#404943;font-size:14px">${outro}</p></div>`,
  };
}

/** In development, emails are printed in the terminal, so there is nothing to set up and no quota to protect. */
export const sendsEmail = (env: Env) => env.ENVIRONMENT !== "development";

async function send(env: Env, to: string, email: Email): Promise<void> {
  const { text, html } = render(email);
  if (!sendsEmail(env)) {
    console.log(`[email] to=${to} subject="${email.subject}" link=${email.action.url}`);
    return;
  }
  const res = await fetch(RESEND_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: `${APP_NAME} <${env.EMAIL_FROM}>`, to: [to], subject: email.subject, text, html }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  await res.body?.cancel();
  if (!res.ok) throw new Error(`Resend answered ${res.status}`);
}

/** Refuse up front rather than accept a sign-up whose email can never arrive. */
export function requireEmailSetup(c: Context<AppEnv>): void {
  if (sendsEmail(c.env) && !c.env.RESEND_API_KEY) {
    throw apiError(503, "Email is not set up yet, so this is not available.");
  }
}

/** Sends after the response, so how long a request takes never reveals whether an account exists. */
export function sendLater(c: Context<AppEnv>, to: string, email: Email): void {
  const task = send(c.env, to, email).catch((err: unknown) => {
    console.error(JSON.stringify({ event: "email_failed", reason: err instanceof Error ? err.message : "unknown" }));
  });
  c.executionCtx.waitUntil(task);
}
