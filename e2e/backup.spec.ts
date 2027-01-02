import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { lift, member, pastWorkout, PASSWORD, routineRecord, settled } from "./helpers.ts";
import { expect, test } from "./test.ts";

const SQUAT = "Barbell_Squat";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const records = () => [pastWorkout("one", 3, "Leg day", [[SQUAT, [lift(80, 5)]]]), pastWorkout("two", 5, "Push day", [[SQUAT, [lift(70, 5)]]]), routineRecord("r", "Legs", [[SQUAT, 3]])];

async function settings(page: Page): Promise<void> {
  await settled(page);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
}
async function backUp(page: Page): Promise<{ name: string; text: string }> {
  const download = page.waitForEvent("download");
  await button(page, "Back up").click();
  const file = await download;
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), "utf8") };
}
const choose = (page: Page, text: string, name = "fit-backup-2027-01-02.json") => page.getByLabel("Backup file").setInputFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(text) });

test("a backup brings back a deleted workout, and nothing else", async ({ page }) => {
  const email = await member(page, records());
  await settings(page);
  await expect(page.getByText(/not encrypted/)).toBeVisible();
  const { name, text } = await backUp(page);
  expect(name).toMatch(/^fit-backup-\d{4}-\d\d-\d\d\.json$/);
  expect(text).not.toContain(email);

  await choose(page, text);
  await expect(dialog(page)).toContainText("It holds 2 workouts and 1 routine.");
  await expect(dialog(page)).toContainText("Everything in it is already here.");
  await button(page, "Close").click();

  await settled(page);
  await page.goto("/history/one");
  await page.getByRole("button", { name: /Delete/ }).click();
  await expect(page.getByText("Workout deleted", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "History", exact: true })).toBeVisible();
  await settings(page);
  await choose(page, text);
  await expect(dialog(page)).toContainText("Will be added: 1 workout.");
  // The phone's back button closes it, and the same file can be chosen again.
  await page.goBack();
  await expect(dialog(page)).toHaveCount(0);
  await choose(page, text);
  await button(page, "Add them").click();
  await expect(page.getByText("Added 1 workout.")).toBeVisible();
  await expect(async () => {
    const answer = (await (await page.request.get("/api/sync")).json()) as { records: { id: string; deleted: boolean }[] };
    expect(answer.records.find((r) => r.id === "one")?.deleted).toBe(false);
  }).toPass({ timeout: 10_000 });
  await settled(page);
  await page.goto("/history");
  await expect(page.getByRole("link", { name: /Leg day|Push day/ })).toHaveCount(2);
});

test("a file that is not a backup changes nothing and says why", async ({ page }) => {
  await member(page, records());
  await settings(page);
  for (const [text, reason] of [
    ["Date,Workout", /cannot be read/],
    ['{"app":"other"}', /not a Fit backup/],
    ['{"app":"fit","format":9}', /newer version/],
    ['{"app":"fit","format":1,"madeAt":"2027-01-02T10:00:00.000Z","records":[{"id":"x"}]}', /damaged/],
  ] as const) {
    await choose(page, text);
    await expect(dialog(page)).toContainText(reason);
    await expect(button(page, "Add them")).toHaveCount(0);
    await button(page, "Close").click();
    await expect(dialog(page)).toHaveCount(0);
  }
});

test.describe("guests", () => {
  const startAsGuest = async (page: Page) => {
    await page.addInitScript(() => localStorage.setItem("fit.test-guest", "1"));
    await page.goto("/login");
    await page.getByRole("button", { name: /without an account/ }).click();
    await button(page, "Continue").click();
    await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  };
  const file = JSON.stringify({ app: "fit", format: 1, madeAt: "2027-01-02T10:00:00.000Z", records: records() });

  test("can restore a backup too, without the server hearing of it", async ({ page }) => {
    await startAsGuest(page);
    const requests: string[] = [];
    page.on("request", (request) => void (request.url().includes("/api/") && requests.push(request.url())));
    await settings(page);
    await choose(page, file);
    await button(page, "Add them").click();
    await expect(page.getByText("Added 2 workouts and 1 routine.")).toBeVisible();
    expect(requests).toEqual([]);
  });

  for (const answer of ["Add", "Delete"] as const)
    test(`workouts left out of an account can be dealt with later: ${answer}`, async ({ page }) => {
      const email = await member(page, [pastWorkout("old", 9, "Run day", [[SQUAT, [lift(60, 5)]]])]);
      await page.context().clearCookies();
      await startAsGuest(page);
      await settings(page);
      await choose(page, file);
      await button(page, "Add them").click();
      await expect(page.getByText(/^Added/)).toBeVisible();
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
      await button(page, "Sign in").click();
      await button(page, "Leave them out").click();
      await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
      await settings(page);
      await expect(page.getByText("2 workouts and 1 routine, not in your account. Adding them replaces nothing.")).toBeVisible();
      if (answer === "Add") {
        await button(page, "Add guest workouts to my account").click();
        await button(page, "Add to my account").click();
      } else {
        await button(page, "Delete guest workouts").click();
        await button(page, "Delete them").click();
      }
      await expect(page.getByText("Guest workouts on this phone")).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem("fit.guest"))).toBeNull();
      await settled(page);
      await page.goto("/history");
      await expect(page.getByRole("link", { name: /Run day/ })).toHaveCount(1);
      await expect(page.getByRole("link", { name: /Leg day|Push day/ })).toHaveCount(answer === "Add" ? 2 : 0);
    });
});
