import type { Context } from "hono";
import { APP_NAME } from "@shared/app";
import type { AppEnv } from "../types";
import { renderEmail, type Email } from "./emailTemplate";
import { apiError } from "./http";

export const RESEND_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 8_000;

/** Tokens go after `#`, which browsers never send to a server, so they cannot end up in logs. */
export const emails = {
  verify: (origin: string, token: string): Email => ({
    subject: `Confirm your email for ${APP_NAME}`,
    preview: "One tap and your account is ready.",
    title: "Confirm your email",
    intro: `Confirm this address to finish setting up your ${APP_NAME} account. Then go back to ${APP_NAME} and sign in with the password you chose for this request.`,
    action: { label: "Confirm email", url: `${origin}/verify#${token}` },
    expiry: "This link works for 24 hours.",
    notYou: "Ignore this email. Without this step, the account cannot be used.",
    reason: `You got this email because someone signed up for ${APP_NAME} with this address.`,
  }),
  setup: (origin: string, token: string): Email => ({
    subject: `Finish setting up your ${APP_NAME} account`,
    preview: "Choose a password and confirm your address.",
    title: "Finish setting up your account",
    intro: `Choose a password to confirm your email and sign in to ${APP_NAME}.`,
    action: { label: "Choose a password", url: `${origin}/reset#${token}` },
    expiry: "This link works for 1 hour.",
    notYou: "Ignore this email if you did not ask for it.",
    reason: `You got this email because someone asked for a new ${APP_NAME} confirmation link.`,
  }),
  reset: (origin: string, token: string): Email => ({
    subject: `Reset your ${APP_NAME} password`,
    preview: "Choose a new password. The link works for 1 hour.",
    title: "Reset your password",
    intro: `Choose a new password for your ${APP_NAME} account.`,
    action: { label: "Choose a new password", url: `${origin}/reset#${token}` },
    expiry: "This link works for 1 hour.",
    notYou: "Ignore this email. Your password stays the same.",
    reason: `You got this email because someone asked to reset the ${APP_NAME} password for this address.`,
  }),
};

/** In development, emails are printed in the terminal, so there is nothing to set up and no quota to protect. */
export const sendsEmail = (env: Env) => env.ENVIRONMENT !== "development";

async function send(env: Env, to: string, email: Email): Promise<void> {
  const { text, html } = renderEmail(email);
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
