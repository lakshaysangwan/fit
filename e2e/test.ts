import { test as base } from "@playwright/test";
import { randomIp } from "./helpers.ts";

/** Console errors that say nothing about the app. */
const HARMLESS = [
  // The browser itself logs refused and offline requests, which several tests cause on purpose.
  /^Failed to load resource/,
  // Android needs this part of the viewport tag, so the keyboard does not cover the Log button. Safari skips it and says so.
  /^Viewport argument key "interactive-widget" not recognized and ignored\.$/,
  // Safari says this of a request that leaving the page cut off. The app only asks its own server, where it can mean nothing else.
  /^\/localhost:\d+\/\S* due to access control checks\.$/,
];

/** Each test comes from its own address, and fails if the page throws or logs an unexpected error. */
export const test = base.extend({
  extraHTTPHeaders: async ({}, use) => use({ "cf-connecting-ip": randomIp() }),
  page: async ({ page }, use) => {
    const problems: string[] = [];
    const report = (problem: string) => void (HARMLESS.some((text) => text.test(problem)) || problems.push(problem));
    // Safari says some of the same things in the one way and some in the other.
    page.on("pageerror", (error) => report(error.message));
    page.on("console", (message) => void (message.type() === "error" && report(message.text())));
    await use(page);
    base.expect(problems).toEqual([]);
  },
});
export { expect } from "@playwright/test";
