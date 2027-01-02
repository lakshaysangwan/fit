import type { Page } from "@playwright/test";
import { lift, member, pastWorkout } from "./helpers.ts";
import { expect, test } from "./test.ts";

test("Fit and dependency licences open offline from Settings", async ({ page, context }) => {
  await member(page);
  await page.goto("/settings");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.getByRole("link", { name: "Licences" }).click();
  await expect(page.getByRole("heading", { name: "Licences" })).toBeVisible();
  await page.getByText("Fit · AGPL-3.0-or-later", { exact: true }).click();
  await expect(page.getByText(/GNU AFFERO GENERAL PUBLIC LICENSE/, { exact: false }).first()).toBeVisible();
  await page.getByText(/^react \d.* · MIT$/).click();
  await expect(page.getByText(/Permission is hereby granted/, { exact: false }).filter({ visible: true }).first()).toBeVisible();
});

const SQUAT = "Barbell_Squat";

/** Opens the app once with a connection, until all of it is on the device. */
async function openOnce(page: Page): Promise<void> {
  await page.goto("/history");
  await expect(page.getByRole("link", { name: /Legs/ })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.getByRole("link", { name: /Legs/ })).toBeVisible();
}

test("after the first download, the app opens with no signal", async ({ page, context }) => {
  await member(page, [pastWorkout("old", 3, "Legs", [[SQUAT, [lift(80, 5)]]])]);
  await openOnce(page);
  await context.setOffline(true);
  await page.goto("/history/old");
  await expect(page.getByRole("heading", { level: 1, name: "Legs" })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByText("Offline. Everything is saved.")).toBeVisible();
});

test("a new account with nothing in it opens with no signal too", async ({ page, context }) => {
  await member(page);
  await page.goto("/settings");
  await expect(page.getByText("Everything is saved to your account.")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
});

test("a workout logged with no signal survives a restart and reaches the account later", async ({ page, context }) => {
  await member(page, [pastWorkout("old", 3, "Legs", [[SQUAT, [lift(80, 5)]]])]);
  await openOnce(page);

  await context.setOffline(true);
  await page.goto("/history/old");
  await page.getByRole("button", { name: "Do it again" }).click();
  await page.getByRole("button", { name: "Log set 1" }).click();
  await expect(page.getByText("All sets done")).toBeVisible();

  // Like the phone closing the app in the middle of a workout.
  await page.reload();
  await expect(page.getByText("All sets done")).toBeVisible();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.getByRole("button", { name: "Save workout" }).click();
  await expect(page.getByText(/Workout saved/)).toBeVisible();

  await context.setOffline(false);
  await expect(async () => {
    const res = await page.request.get("/api/sync");
    const { records } = (await res.json()) as { records: { data: { finishedAt: number | null } }[] };
    expect(records.filter((r) => r.data.finishedAt !== null)).toHaveLength(2);
  }).toPass({ timeout: 15_000 });
});

test("the public pages open with no signal once the app is on the device", async ({ page, context }) => {
  await member(page);
  await page.goto("/settings");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  await page.goto("/delete-account");
  await expect(page.getByRole("heading", { level: 1, name: "Delete your Fit account" })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
});
