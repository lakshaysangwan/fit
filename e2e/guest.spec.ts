import type { Page } from "@playwright/test";
import { emailedLink, lift, member, newEmail, PASSWORD, pastWorkout, routineRecord, run, settled } from "./helpers.ts";
import { expect, test } from "./test.ts";

// Only the Android app has guests. This switches the same screens on in the browser.
const allowGuests = (page: Page) => page.addInitScript(() => localStorage.setItem("fit.test-guest", "1"));
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const workouts = (page: Page) => page.getByRole("link", { name: /Squat day/ });

async function startAsGuest(page: Page): Promise<void> {
  await allowGuests(page);
  await page.goto("/login");
  await button(page, "Continue without an account").click();
  await expect(page.getByText(/If you uninstall Fit/)).toBeVisible();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(heading(page, "Today")).toBeVisible();
}

/** Puts a finished workout on the phone, as the log would have. */
async function log(page: Page, name: string): Promise<void> {
  const record = pastWorkout("guest-workout", 2, name, [["Barbell_Squat", [lift(80, 5)]]]);
  await page.evaluate(
    ({ id, kind, data, updatedAt }) =>
      new Promise<void>((resolve, reject) => {
        const opening = indexedDB.open("fit-guest");
        opening.onerror = () => reject(new Error("no database"));
        opening.onsuccess = () => {
          const saving = opening.result.transaction("records", "readwrite");
          saving.objectStore("records").put({ id, kind, data, updatedAt, dirty: 1 });
          saving.oncomplete = () => {
            opening.result.close();
            resolve();
          };
        };
      }),
    record,
  );
}

async function signIn(page: Page, email: string): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await button(page, "Sign in").click();
}

/** An account made somewhere else. The cookie goes, so that this page is not signed in. */
async function otherAccount(page: Page, records: Parameters<typeof member>[1]): Promise<string> {
  const email = await member(page, records);
  await page.context().clearCookies();
  return email;
}

test("the website always asks for an account", async ({ page }) => {
  for (const path of ["/login", "/signup"]) {
    await page.goto(path);
    await expect(heading(page, path === "/login" ? "Sign in" : "Create your account")).toBeVisible();
    await expect(button(page, /without an account/)).toHaveCount(0);
  }
});

test("a guest logs a workout without the server ever hearing of it, and is still there after a restart", async ({ page }) => {
  await startAsGuest(page);
  const requests: string[] = [];
  page.on("request", (request) => void (request.url().includes("/api/") && requests.push(request.url())));
  await log(page, "Squat day");
  await page.goto("/history/guest-workout");
  await button(page, "Do it again").click();
  await button(page, "Log set 1").click();
  await button(page, "Finish workout").click();
  await button(page, "Save workout").click();
  await expect(page.getByText(/Workout saved/)).toBeVisible();
  await page.goto("/history");
  await expect(workouts(page)).toHaveCount(2);
  await page.goto("/settings");
  await expect(page.getByText("Saved on this phone only")).toBeVisible();
  await expect(button(page, "Sync now")).toHaveCount(0);
  await expect(button(page, "Sign out")).toHaveCount(0);
  const download = page.waitForEvent("download");
  await button(page, "Download").click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);
  expect(requests).toEqual([]);
});

test("a new account asks before taking the guest's workouts along", async ({ page, context }) => {
  await startAsGuest(page);
  await log(page, "Squat day");
  await page.goto("/settings");
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByText(/can move into your account/)).toBeVisible();
  const email = newEmail();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await button(page, "Create account").click();
  await expect(heading(page, "Check your email")).toBeVisible();

  const inbox = await context.newPage();
  await inbox.goto(await emailedLink(email, "verify"));
  await expect(heading(inbox, "Email confirmed")).toBeVisible();
  await inbox.close();

  await button(page, "I confirmed my email").click({ timeout: 2_000 }).catch(() => undefined); // It may sign in by itself.
  await expect(heading(page, "Add your guest workouts?")).toBeVisible();
  const before = await page.request.get("/api/sync");
  expect((await before.json()).records).toEqual([]);
  await button(page, "Add to my account").click();
  await expect(heading(page, "Today")).toBeVisible();
  await settled(page);
  await page.goto("/history");
  await expect(workouts(page)).toHaveCount(1);
  await expect(async () => {
    const { records } = (await (await page.request.get("/api/sync")).json()) as { records: { id: string }[] };
    expect(records.map(({ id }) => id)).toContain("guest-workout");
  }).toPass({ timeout: 10_000 });
  expect(await page.evaluate(() => localStorage.getItem("fit.guest"))).toBeNull();
});

test("an account with data of its own is asked about first, and keeps everything", async ({ page }) => {
  const email = await otherAccount(page, [pastWorkout("old", 5, "Run day", [["Running_Treadmill", [run(5, 30)]]]), routineRecord("r", "Legs", [["Barbell_Squat", 3]])]);
  await startAsGuest(page);
  await log(page, "Squat day");
  await page.goto("/login");
  await signIn(page, email);
  await expect(heading(page, "Add your guest workouts?")).toBeVisible();
  // Closing the app is not an answer.
  await page.reload();
  await expect(heading(page, "Add your guest workouts?")).toBeVisible();
  await button(page, "Add to my account").click();
  await expect(heading(page, "Today")).toBeVisible();
  await page.goto("/history");
  await expect(workouts(page)).toHaveCount(1);
  await expect(page.getByRole("link", { name: /Run day/ })).toHaveCount(1);
});

test("workouts that are left out stay with the guest, and the account's never show there", async ({ page }) => {
  const email = await otherAccount(page, [pastWorkout("old", 5, "Run day", [["Running_Treadmill", [run(5, 30)]]])]);
  await startAsGuest(page);
  await log(page, "Squat day");
  await page.goto("/login");
  await signIn(page, email);
  await button(page, "Leave them out").click();
  await expect(heading(page, "Today")).toBeVisible();
  await page.goto("/history");
  await expect(page.getByRole("link", { name: /Run day/ })).toHaveCount(1);
  await expect(workouts(page)).toHaveCount(0);

  // The session ends by itself: that leads to signing in, not to the guest.
  await page.context().clearCookies();
  await page.reload();
  await expect(page.getByText(/Your session ended/)).toBeVisible();
  await page.reload();
  await expect(heading(page, "Sign in")).toBeVisible();
  await button(page, "Open the guest workouts on this phone").click();
  await expect(heading(page, "Today")).toBeVisible();
  await page.goto("/history");
  await expect(workouts(page)).toHaveCount(1);
  await expect(page.getByRole("link", { name: /Run day/ })).toHaveCount(0);
});

test("an empty guest session opens the account without a transfer prompt", async ({ page }) => {
  const email = await otherAccount(page, []);
  await startAsGuest(page);
  await page.goto("/login");
  await signIn(page, email);
  await expect(heading(page, "Today")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("fit.guest"))).toBeNull();
});

test("Settings asks before moving guest workouts that were left out", async ({ page }) => {
  const email = await otherAccount(page, []);
  await startAsGuest(page);
  await log(page, "Squat day");
  await page.goto("/login");
  await signIn(page, email);
  await button(page, "Leave them out").click();
  await expect(heading(page, "Today")).toBeVisible();
  await page.goto("/settings");
  await button(page, "Add guest workouts to my account").click();
  await expect(page.getByRole("dialog")).toContainText(email);
  expect((await (await page.request.get("/api/sync")).json()).records).toEqual([]);
  await button(page, "Leave them out").click();
  await expect(page.getByText("Guest workouts on this phone")).toBeVisible();
  await button(page, "Add guest workouts to my account").click();
  await button(page, "Add to my account").click();
  await expect(page.getByText("Your guest workouts are in your account now.")).toBeVisible();
  await page.goto("/history");
  await expect(workouts(page)).toHaveCount(1);
});

test("a guest can look at signing in and go back, or delete everything", async ({ page }) => {
  await startAsGuest(page);
  await log(page, "Squat day");
  await page.goto("/settings");
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Back to my workouts" }).click();
  await expect(heading(page, "Today")).toBeVisible();

  await page.goto("/settings");
  await button(page, "Delete guest data").click();
  await button(page, "Delete everything").click();
  await expect(heading(page, "Sign in")).toBeVisible();
  await button(page, "Continue without an account").click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(heading(page, "Today")).toBeVisible();
  await page.goto("/history");
  await expect(heading(page, "History")).toBeVisible();
  await expect(workouts(page)).toHaveCount(0);
});
