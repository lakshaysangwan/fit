import type { Page } from "@playwright/test";
import { emailedLink, member, newcomer, newEmail, PASSWORD, settled } from "./helpers.ts";
import { expect, test } from "./test.ts";

const NEW_PASSWORD = "a brand new password";

const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const emailField = (page: Page) => page.getByLabel("Email");
const passwordField = (page: Page) => page.getByLabel("Password", { exact: true });
/** Browsers under test never hide a tab, so this says what a phone says when someone comes back to the app. */
const comeBack = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const stored = (page: Page) => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await emailField(page).fill(email);
  await passwordField(page).fill(password);
  await button(page, "Sign in").click();
}

test("other tabs reload on sign-out and sign-in", async ({ page, context }) => {
  const first = await member(page);
  await page.goto("/settings");
  await expect(page.getByText(first, { exact: true })).toBeVisible();
  const secondTab = await context.newPage();
  await secondTab.goto("/settings");
  await expect(secondTab.getByText(first, { exact: true })).toBeVisible();
  await button(page, "Sign out").click();
  await expect(heading(secondTab, "Sign in")).toBeVisible();
  const second = await member(page);
  await signIn(page, second, PASSWORD);
  await expect(heading(secondTab, "Today")).toBeVisible();
  await secondTab.goto("/settings");
  await expect(secondTab.getByText(second, { exact: true })).toBeVisible();
});

test("sign up, open the link elsewhere, and the app lets you in by itself", async ({ page, context }) => {
  const email = newEmail();
  await page.goto("/");
  await page.getByRole("link", { name: "Create account" }).first().click();
  await expect(heading(page, "Create your account")).toBeVisible();
  await expect(page.getByText(/you agree to the privacy policy/)).toBeVisible();
  await emailField(page).fill(email);
  await passwordField(page).fill(PASSWORD);
  await button(page, "Create account").click();
  await expect(heading(page, "Check your email")).toBeVisible();
  await expect(page).toHaveURL("/check-email");
  await button(page, "I confirmed my email").click();
  await expect(page.getByText("Not confirmed yet")).toBeVisible();

  // The link opens somewhere else, as it does from a phone's mail app.
  const mail = await context.newPage();
  await mail.goto(await emailedLink(email, "verify"));
  await expect(heading(mail, "Email confirmed")).toBeVisible();
  expect(mail.url()).not.toContain("#");
  await mail.close();

  await comeBack(page);
  await expect(heading(page, "Today")).toBeVisible();
});

/** What the Android app does with a link that opens it: a step to that page, without loading anything. */
const openInApp = (page: Page, link: string) =>
  page.evaluate((to) => {
    window.history.pushState({ idx: ((window.history.state as { idx?: number } | null)?.idx ?? 0) + 1, key: to }, "", to);
    window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
  }, new URL(link).pathname + new URL(link).hash);

test("a link that opens in the app itself signs in whoever was waiting for it", async ({ page }) => {
  const email = newEmail();
  await page.goto("/signup");
  await emailField(page).fill(email);
  await passwordField(page).fill(PASSWORD);
  await button(page, "Create account").click();
  await expect(heading(page, "Check your email")).toBeVisible();

  const link = await emailedLink(email, "verify");
  await openInApp(page, link.replace(/#.*/, "#not-the-right-one"));
  await expect(heading(page, "This link did not work")).toBeVisible();
  // The second link starts afresh, although the page is already open.
  await openInApp(page, link);
  await expect(heading(page, "Email confirmed")).toBeVisible();
  expect(page.url()).not.toContain("#");
  await button(page, "Continue").click();
  await expect(heading(page, "Today")).toBeVisible();
});

test("mistakes show at their field, which gets the focus, and go away when it changes", async ({ page }) => {
  await page.goto("/signup");
  await emailField(page).fill("not an email");
  await passwordField(page).fill("short");
  await button(page, "Create account").click();
  await expect(page.getByText("Enter a valid email")).toBeVisible();
  await expect(page.getByText("Use at least 10 characters")).toBeVisible();
  await expect(emailField(page)).toBeFocused();
  await emailField(page).fill("me@example.com");
  await expect(page.getByText("Enter a valid email")).toBeHidden();
  await button(page, "Create account").click();
  await expect(passwordField(page)).toBeFocused();
});

test("reloading the check-your-email page keeps the address, and never the password", async ({ page }) => {
  const email = newEmail();
  await page.goto("/signup");
  await emailField(page).fill(email);
  await passwordField(page).fill(PASSWORD);
  await button(page, "Create account").click();
  await expect(heading(page, "Check your email")).toBeVisible();
  expect(await stored(page)).not.toContain(PASSWORD);
  await settled(page);

  await page.reload();
  await expect(page.getByText(email)).toBeVisible();
  await expect(emailField(page)).toHaveValue(email);
  const token = (await emailedLink(email, "verify")).split("#")[1];
  await page.request.post("/api/auth/verify", { data: { token }, headers: { origin: new URL(page.url()).origin } });
  await passwordField(page).fill(PASSWORD);
  await button(page, "Sign in").click();
  await expect(heading(page, "Today")).toBeVisible();
});

test("signing in before confirming says so, and can send a new link", async ({ page, context }) => {
  const email = await newcomer(page);
  const firstLink = await emailedLink(email, "verify");
  await page.goto("/login");
  await signIn(page, email, PASSWORD);
  await expect(heading(page, "Confirm your email first")).toBeVisible();
  await expect(page.getByText(/We sent/)).toBeHidden();

  await button(page, "Send a new link").click();
  await expect(page.getByText(/a new link is on its way/)).toBeVisible();
  await expect(async () => expect(await emailedLink(email, "verify")).not.toBe(firstLink)).toPass();
  const mail = await context.newPage();
  await mail.goto(await emailedLink(email, "verify"));
  await expect(heading(mail, "Email confirmed")).toBeVisible();

  await button(page, "I confirmed my email").click();
  await expect(heading(page, "Today")).toBeVisible();
});

test("a confirmed email stays confirmed after a reload, and the link cannot be used twice", async ({ page }) => {
  const link = await emailedLink(await newcomer(page), "verify");
  await page.goto(link);
  await expect(heading(page, "Email confirmed")).toBeVisible();
  await settled(page);
  await page.reload();
  await expect(heading(page, "Email confirmed")).toBeVisible();

  // A blank page in between, because a new part after # alone does not load the page again.
  await page.goto("about:blank");
  await page.goto(link);
  await expect(heading(page, "This link did not work")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
});

test("signing up with an address that already has an account leads back in", async ({ page, context }) => {
  const email = await member(page);
  await context.clearCookies();
  await page.goto("/signup");
  await emailField(page).fill(email);
  await passwordField(page).fill(NEW_PASSWORD);
  await button(page, "Create account").click();
  const taken = page.getByText("You already have an account with this email. Sign in instead.");
  await expect(taken).toBeVisible();
  await expect(heading(page, "Create your account")).toBeVisible();

  // Another address is a new start.
  await emailField(page).fill(newEmail());
  await expect(taken).toBeHidden();
  await emailField(page).fill(email);
  await expect(taken).toBeVisible();

  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(heading(page, "Forgot your password?")).toBeVisible();
  await expect(emailField(page)).toHaveValue(email);
  await page.goBack();

  await emailField(page).fill(email);
  await passwordField(page).fill(NEW_PASSWORD);
  await button(page, "Create account").click();
  await expect(taken).toBeVisible();
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(heading(page, "Sign in")).toBeVisible();
  await expect(emailField(page)).toHaveValue(email);
  await passwordField(page).fill(PASSWORD);
  await button(page, "Sign in").click();
  await expect(heading(page, "Today")).toBeVisible();
});

test("a forgotten password can be replaced, also after the page was reloaded", async ({ page, context }) => {
  const email = await member(page);
  await context.clearCookies();
  await page.goto("/login");
  await signIn(page, email, "not the password");
  await expect(page.getByText("Email or password is incorrect")).toBeVisible();

  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(heading(page, "Forgot your password?")).toBeVisible();
  await expect(emailField(page)).toHaveValue(email);
  await button(page, "Send the link").click();
  await expect(heading(page, "Check your email")).toBeVisible();

  const link = await emailedLink(email, "reset");
  await page.goto(link);
  await expect(page).not.toHaveURL(/#/);
  await settled(page);
  await page.reload();
  await page.getByLabel("New password").fill(NEW_PASSWORD);
  await button(page, "Save password").click();
  await expect(heading(page, "Password changed")).toBeVisible();
  expect(await stored(page)).not.toContain(link.split("#")[1]!);
  await page.reload();
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(heading(page, "Sign in")).toBeVisible();
  await signIn(page, email, NEW_PASSWORD);
  await expect(heading(page, "Today")).toBeVisible();
});

test("a reset link that no longer works says so and offers a new one", async ({ page }) => {
  for (const token of ["short", "x".repeat(40)]) {
    await page.goto("about:blank");
    await page.goto(`/reset#${token}`);
    await page.getByLabel("New password").fill(NEW_PASSWORD);
    await button(page, "Save password").click();
    await expect(heading(page, "This link did not work")).toBeVisible();
    await settled(page);
  }
  await page.reload();
  await expect(heading(page, "Open the link from your email")).toBeVisible();
  await page.getByRole("link", { name: "Get a new link" }).click();
  await expect(heading(page, "Forgot your password?")).toBeVisible();
});

test.describe("when the server says not now", () => {
  // Otherwise the app's own worker may fetch these, and then the answers below are not used.
  test.use({ serviceWorkers: "block" });
  const refuse = (page: Page, path: string, status: number, code: string, error: string) =>
    page.route(`**/api/auth/${path}`, (route) => route.fulfill({ status, json: { error, code } }));
  const CLOSED = "We have sent all the emails we can for today. Try again tomorrow.";
  const LOCKED = "Too many wrong passwords for this address. Wait an hour, or choose Forgot password to set a new one.";

  test("its words show as they are, and what was typed stays", async ({ page }) => {
    await refuse(page, "signup", 503, "unavailable", CLOSED);
    await refuse(page, "forgot", 503, "unavailable", CLOSED);
    await refuse(page, "login", 429, "rate_limited", LOCKED);
    await page.goto("/signup");
    await emailField(page).fill("me@example.com");
    await passwordField(page).fill(PASSWORD);
    await button(page, "Create account").click();
    await expect(page.getByRole("alert")).toHaveText(CLOSED);
    await expect(passwordField(page)).toHaveValue(PASSWORD);
    await expect(button(page, "Create account")).toBeEnabled();

    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(heading(page, "Sign in")).toBeVisible();
    await passwordField(page).fill("not the password");
    await button(page, "Sign in").click();
    await expect(page.getByRole("alert")).toHaveText(LOCKED);

    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(heading(page, "Forgot your password?")).toBeVisible();
    await expect(emailField(page)).toHaveValue("me@example.com");
    await button(page, "Send the link").click();
    await expect(page.getByRole("alert")).toHaveText(CLOSED);
  });

  test("waiting for the link offers the way out it names", async ({ page }) => {
    await page.goto("/signup");
    await emailField(page).fill(newEmail());
    await passwordField(page).fill(PASSWORD);
    await button(page, "Create account").click();
    await expect(heading(page, "Check your email")).toBeVisible();
    await refuse(page, "login", 429, "rate_limited", LOCKED);
    await button(page, "I confirmed my email").click();
    await expect(page.getByRole("alert")).toHaveText(LOCKED);
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(heading(page, "Forgot your password?")).toBeVisible();
  });
});

test("signing out leaves nothing on the device", async ({ page }) => {
  await member(page);
  await page.goto("/settings");
  await expect(page.getByText("Everything is saved to your account")).toBeVisible();
  await button(page, "Sign out").click();
  await expect(heading(page, "Sign in")).toBeVisible();
  expect(await page.evaluate(async () => (await indexedDB.databases()).filter((d) => d.name?.startsWith("fit-")).length)).toBe(0);
});
