import type { Page } from "@playwright/test";
import { SUPPORT_EMAIL } from "../shared/app.ts";
import { member, settled } from "./helpers.ts";
import { expect, test } from "./test.ts";

test("public pages and app settings link to the source repository", async ({ page }) => {
  for (const path of ["/", "/privacy", "/delete-account"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "Source on GitHub" })).toHaveAttribute("href", "https://github.com/lakshaysangwan/fit");
  }
  await member(page);
  await page.goto("/settings");
  await expect(page.getByRole("link", { name: "Source on GitHub" })).toHaveAttribute("href", "https://github.com/lakshaysangwan/fit");
});

const WELCOME = "The workout log that remembers your last set";
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

test("someone new sees what Fit is, and can go on from there", async ({ page }) => {
  await page.goto("/");
  await expect(title(page, WELCOME)).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://fit.lakshaysangwan.dev/");
  // Every picture has to be there once it is needed.
  for (const picture of await page.locator("main img:visible").all()) {
    await picture.scrollIntoViewIfNeeded();
    await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBe(780);
  }
  await page.getByRole("link", { name: "Create account" }).first().click();
  await expect(title(page, "Create your account")).toBeVisible();
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await expect(title(page, "Sign in")).toBeVisible();
});

test("the Android app is offered everywhere but on iPhone and iPad", async ({ page }) => {
  await page.goto("/");
  const isApple = await page.evaluate(() => CSS.supports("-webkit-touch-callout", "none"));
  const link = page.getByRole("link", { name: "Get the Android app" }).first();
  if (isApple) return expect(link).toBeHidden();
  await expect(link).toHaveAttribute("href", /releases\/latest\/download\/Fit\.apk$/);
});

test("someone signed in goes straight to Today", async ({ page }) => {
  await member(page);
  const answer = await page.goto("/");
  expect(await answer!.text()).not.toContain(WELCOME);
  await expect(title(page, "Today")).toBeVisible();
});

test("signing out leads to the sign-in page, and the start page is for newcomers again", async ({ page }) => {
  await member(page);
  await page.goto("/settings");
  await page.evaluate(() => navigator.serviceWorker?.ready);
  await settled(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(title(page, "Sign in")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  // The installed app answers here, and hands over.
  await page.goto("/");
  await expect(title(page, WELCOME)).toBeVisible();
  // A page of someone's own still asks to sign in.
  await page.goto("/history");
  await expect(title(page, "Sign in")).toBeVisible();
});

test("the privacy policy and the way to delete an account can be read by anyone, from everywhere", async ({ page }) => {
  for (const from of ["/", "/login", "/signup"]) {
    await page.goto(from);
    await page.getByRole("link", { name: "Privacy policy", exact: true }).last().click();
    await expect(title(page, "Privacy policy")).toBeVisible();
    await expect(page.getByText(/Last updated/)).toBeVisible();
    await page.goto(from);
    await page.getByRole("link", { name: "Delete your account", exact: true }).last().click();
    await expect(title(page, "Delete your Fit account")).toBeVisible();
    await expect(page.getByRole("link", { name: SUPPORT_EMAIL })).toHaveAttribute("href", new RegExp(`^mailto:${SUPPORT_EMAIL}`));
  }
  await member(page);
  await page.goto("/settings");
  await settled(page);
  await page.getByRole("link", { name: "Privacy policy" }).click();
  await expect(title(page, "Privacy policy")).toBeVisible();
});

test("the app on Android starts at the sign-in page", async ({ page, context }) => {
  // Without a session, the app itself is only served from a browser that has it installed, or from the phone.
  await context.addInitScript(() => localStorage.setItem("fit.test-guest", "1"));
  await page.route(/:\d+\/$/, async (route) => route.fulfill({ response: await route.fetch({ url: new URL("/index.html", route.request().url()).href }) }));
  await page.goto("/");
  await expect(title(page, "Sign in")).toBeVisible();
});
