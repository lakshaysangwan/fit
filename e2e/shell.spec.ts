import type { Page } from "@playwright/test";
import type { SyncRecord, Workout } from "../shared/schemas.ts";
import { lift, member, pastWorkout, PASSWORD } from "./helpers.ts";
import { expect, test } from "./test.ts";

const SQUAT = "Barbell_Squat";
const SYNC_URL = "**/api/sync*";
const DARK_PAGE = "rgb(14, 21, 21)";
const LIGHT_PAGE = "rgb(246, 248, 249)";

const legs = (id = "old", daysAgo = 3) => pastWorkout(id, daysAgo, "Legs", [[SQUAT, [lift(80, 5)]]]);
const manyWorkouts = (count: number) => Array.from({ length: count }, (_, i) => pastWorkout(`w${i}`, i + 1, `Workout ${i}`, [[SQUAT, [lift(80, 5)]]]));
/** A workout in progress, with one set just logged and one to go. */
function inProgress(): SyncRecord {
  const record = pastWorkout("live", 0, "Push", [[SQUAT, [{ ...lift(80, 5), doneAt: Date.now() }, { ...lift(80, 5), doneAt: null }]]]);
  return { ...record, data: { ...(record.data as Workout), startedAt: Date.now() - 600_000, finishedAt: null } } as SyncRecord;
}

const isPhone = (page: Page) => page.viewportSize()!.width < 900;
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const pageColor = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const barColor = (page: Page) => page.locator('meta[name="theme-color"]').getAttribute("content");

test.describe("the first download on a device", () => {
  test("nothing looks empty while it is under way", async ({ page }) => {
    await member(page, [legs()]);
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route(SYNC_URL, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/history");
    await expect(page.getByText("Loading your workouts…")).toBeVisible();
    await expect(page.getByRole("heading")).toHaveCount(0);
    answer();
    await expect(page.getByRole("link", { name: /Legs/ })).toBeVisible();
  });

  test("a link to a workout opens that workout", async ({ page }) => {
    await member(page, [legs()]);
    await page.goto("/history/old");
    await expect(heading(page, "Legs")).toBeVisible();
    await expect(page).toHaveURL("/history/old");
  });

  test("a failure says so and can be tried again", async ({ page }) => {
    await member(page, [legs()]);
    await page.route(SYNC_URL, (route) => route.abort());
    await page.goto("/history");
    await expect(page.getByText("Could not load your workouts. Check your connection.")).toBeVisible();
    await page.unroute(SYNC_URL);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("link", { name: /Legs/ })).toBeVisible();
  });
});

test("a full account explains the problem and leaves pending changes on this device", async ({ page }) => {
  await member(page, [inProgress()]);
  let pushes = 0;
  await page.route(SYNC_URL, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    pushes++;
    await route.fulfill({ status: 413, json: { code: "storage_limit", error: "Account full" } });
  });
  await page.clock.install();
  await page.goto("/workout");
  await page.getByRole("button", { name: "Log set 2", exact: true }).click();
  await page.goto("/settings");
  const full = "Your account is full. Your changes are safe on this device.";
  await expect(page.getByText(full, { exact: true })).toBeVisible();
  const attempted = pushes;
  expect(attempted).toBeGreaterThan(0);
  await page.clock.fastForward(70_000);
  await expect(page.getByText(full, { exact: true })).toBeVisible();
  expect(pushes).toBe(attempted);
});

test.describe("finding the way", () => {
  test("going back returns to the same place in a long list", async ({ page }) => {
    test.skip(!isPhone(page), "side by side, the list never leaves the screen");
    await member(page, manyWorkouts(40));
    await page.goto("/history");
    const scrolled = () => page.evaluate(() => document.querySelector("main")!.scrollTop);
    const row = page.getByRole("link", { name: /Workout 30\b/ });
    await row.scrollIntoViewIfNeeded();
    const before = await scrolled();
    expect(before).toBeGreaterThan(500);

    await row.click();
    await expect(heading(page, "Workout 30")).toBeVisible();
    expect(await scrolled()).toBe(0);
    await page.goBack();
    await expect(heading(page, "History")).toBeVisible();
    expect(Math.abs((await scrolled()) - before)).toBeLessThan(5);

    await row.click();
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(heading(page, "History")).toBeVisible();
    expect(Math.abs((await scrolled()) - before)).toBeLessThan(5);
  });

  test("side by side, the open workout is in view in the list, and the list stays where it is", async ({ page }) => {
    test.skip(isPhone(page), "a phone shows the list or the workout");
    await member(page, manyWorkouts(40));
    await page.goto("/history/w30");
    await expect(heading(page, "Workout 30")).toBeVisible();
    await expect(page.getByRole("link", { name: /Workout 30\b/ })).toBeInViewport();
    await expect(page.getByRole("link", { name: "Back", exact: true })).toBeHidden();

    const next = page.getByRole("link", { name: /Workout 31\b/ });
    const before = (await next.boundingBox())!.y;
    await next.click();
    await expect(heading(page, "Workout 31")).toBeFocused();
    expect((await next.boundingBox())!.y).toBe(before);
  });

  test("side by side, the newest workout opens by itself, and back still leaves", async ({ page }) => {
    test.skip(isPhone(page), "a phone shows the list or the workout");
    await member(page, manyWorkouts(3));
    await page.goto("/settings");
    await page.getByRole("link", { name: "History", exact: true }).click();
    await expect(page).toHaveURL("/history/w0");
    await expect(heading(page, "Workout 0")).toBeVisible();
    // The person asked for the list, so that is what a screen reader hears first.
    await expect(page.getByRole("heading", { level: 2, name: "History", exact: true })).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL("/settings");

    await page.goto("/history");
    await expect(heading(page, "Workout 0")).toBeVisible();
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  });

  test("back closes the top sheet first, and then the one below it", async ({ page }) => {
    await member(page);
    await page.goto("/routines/new");
    await page.getByRole("button", { name: /^Add exercise/ }).click();
    const picker = page.getByRole("textbox", { name: "Search exercises" }).or(page.getByRole("searchbox", { name: "Search exercises" }));
    await picker.fill("zzz");
    await page.getByRole("button", { name: /^Create/ }).click();
    const create = page.getByRole("heading", { name: "Create exercise" });
    await expect(create).toBeVisible();
    await page.goBack();
    await expect(create).toBeHidden();
    await expect(picker).toHaveValue("zzz");
    await page.goBack();
    await expect(picker).toBeHidden();
    await expect(heading(page, "New routine")).toBeVisible();
  });

  test("a menu item can open a sheet, and back closes that sheet", async ({ page }) => {
    await member(page, [inProgress()]);
    await page.goto("/workout");
    await page.getByRole("button", { name: /^Options for/ }).click();
    await page.getByRole("menuitem", { name: "Replace exercise" }).click();
    const picker = page.getByRole("heading", { name: "Replace exercise" });
    await expect(picker).toBeVisible();
    await expect(page.getByRole("menuitem")).toHaveCount(0);
    await page.goBack();
    await expect(picker).toBeHidden();
    await expect(page).toHaveURL(/\/workout$/);
  });

  test("the back arrow returns to where someone came from", async ({ page }) => {
    test.skip(!isPhone(page), "the arrow is not shown side by side");
    await member(page, [legs()]);
    await page.goto(`/progress/${SQUAT}`);
    await page.locator('a[href="/history/old"]').first().click();
    await expect(heading(page, "Legs")).toBeVisible();
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL(`/progress/${SQUAT}`);
    // This page was opened directly, so there is nothing to go back to.
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL("/progress");
  });

  test("after signing in by keyboard the title has the focus without a ring, and Tab goes on to a control with one", async ({ page, context, browserName }) => {
    const email = await member(page, [legs()]);
    await context.clearCookies();
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).click();
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press("Enter");
    await expect(heading(page, "Today")).toBeFocused();
    const ring = () => page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
    expect(await ring()).toBe("none");
    await page.emulateMedia({ forcedColors: "active" });
    expect(await ring()).toBe("none");
    // Safari only tabs to links when that is switched on in its settings.
    if (browserName === "webkit") return;
    await page.keyboard.press("Tab");
    await expect(heading(page, "Today")).not.toBeFocused();
    expect(await ring()).toBe("solid");
    await page.emulateMedia({ forcedColors: "none" });
    expect(await ring()).toBe("solid");
  });

  test("each page has one title, which names the tab and gets the focus", async ({ page }) => {
    await member(page, [legs(), pastWorkout("older", 9, "Chest day", [[SQUAT, [lift(70, 5)]]])]);
    await page.goto("/settings");
    await page.getByRole("link", { name: "History", exact: true }).click();
    await page.getByRole("link", { name: /Chest day/ }).click();
    await expect(heading(page, "Chest day")).toBeFocused();
    // The ring is for people who use a keyboard.
    expect(await heading(page, "Chest day").evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("none");
    await expect(page).toHaveTitle("Chest day · Fit");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await expect(heading(page, "Settings")).toBeFocused();
    await expect(page).toHaveTitle("Settings · Fit");
  });
});

test.describe("messages", () => {
  test("Undo outlives the page a workout was deleted on, and covers no header button", async ({ page }) => {
    await member(page, [legs(), pastWorkout("older", 9, "Chest day", [[SQUAT, [lift(70, 5)]]])]);
    await page.goto("/history/old");
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    const undo = page.getByRole("button", { name: "Undo" });
    await expect(undo).toBeVisible();
    await expect(page.getByRole("status").filter({ has: undo })).toContainText("deleted");

    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await expect(heading(page, "Settings")).toBeVisible();
    await expect(undo).toBeVisible();
    const header = (await page.locator("main header").first().boundingBox())!;
    const message = (await page.locator(".MuiSnackbarContent-root").boundingBox())!;
    const isBelow = message.y >= header.y + header.height;
    const isLeftOf = message.x + message.width <= header.x;
    expect(isBelow || isLeftOf).toBe(true);

    await undo.click();
    await page.getByRole("link", { name: "History", exact: true }).click();
    await expect(page.getByRole("link", { name: /Legs/ })).toBeVisible();
  });
});

test("the workout in progress is one tap away, with the rest counting down", async ({ page }) => {
  await member(page, [legs(), inProgress()]);
  await page.goto("/settings");
  const bar = page.getByRole("link", { name: /Push.*Rest [01]:\d\d.*Resume/ });
  await expect(bar).toBeVisible();
  await bar.click();
  await expect(page).toHaveURL("/workout");
});

test.describe("light and dark", () => {
  test.use({ colorScheme: "light", serviceWorkers: "block" });

  test("dark chosen by hand covers the whole page, from the first moment after a reload", async ({ page }) => {
    await member(page);
    await page.goto("/settings");
    expect(await pageColor(page)).toBe(LIGHT_PAGE);
    await page.getByRole("button", { name: "Dark" }).click();
    await expect.poll(() => pageColor(page)).toBe(DARK_PAGE);
    await expect.poll(() => barColor(page)).toBe(DARK_PAGE);

    // Without the app itself, what is left is what people see before it has loaded.
    await page.route("**/assets/*.js", (route) => route.abort());
    await page.reload();
    await expect(page.getByRole("heading")).toHaveCount(0);
    expect(await pageColor(page)).toBe(DARK_PAGE);
    expect(await barColor(page)).toBe(DARK_PAGE);

    await page.unroute("**/assets/*.js");
    await page.reload();
    await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Auto" }).click();
    await expect.poll(() => barColor(page)).toBe(LIGHT_PAGE);
  });
});

test.describe("settings", () => {
  test("every option stays on the screen on a small phone with large text", async ({ page }) => {
    await member(page);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/settings");
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await expect(page.getByRole("button", { name: "3:00" })).toBeVisible();
    const cutOff = await page.evaluate(() =>
      Array.from(document.querySelectorAll("main button, nav a")).filter((el) => {
        const { left, right } = el.getBoundingClientRect();
        return left < 0 || right > innerWidth || el.scrollWidth > el.clientWidth;
      }).length,
    );
    expect(cutOff).toBe(0);
    expect(await page.evaluate(() => document.querySelector("main")!.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test("deleting the account asks for the password and says when it is done", async ({ page }) => {
    await member(page, [legs()]);
    await page.goto("/settings");
    await page.getByRole("button", { name: "Delete account" }).click();
    await expect(page.getByLabel("Your password")).toBeFocused();
    await page.keyboard.type("not the password");
    await page.keyboard.press("Enter");
    await expect(page.getByText("That password is not right")).toBeVisible();
    await page.getByLabel("Your password").fill(PASSWORD);
    await page.keyboard.press("Enter");
    await expect(page.getByText("Your account and all its data were deleted.")).toBeVisible();
  });

  test("the back button closes a question instead of leaving", async ({ page }) => {
    await member(page);
    await page.goto("/settings");
    await page.getByRole("button", { name: "Delete account" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(heading(page, "Settings")).toBeVisible();
  });
});
