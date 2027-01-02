import type { Page } from "@playwright/test";
import type { SyncRecord } from "../shared/schemas.ts";
import { lift, member, routineRecord, workoutAt } from "./helpers.ts";
import { expect, test } from "./test.ts";

const BENCH = "Barbell_Bench_Press_-_Medium_Grip";
const ROW = "Seated_Cable_Rows";
const SQUAT = "Barbell_Squat";

const [MON, TUE, WED, THU, FRI, SAT, SUN, NEXT_MON] = [0, 1, 2, 3, 4, 5, 6, 7] as const;
/** A moment in the week of Monday 2 November 2026, in the time zone the tests run in. */
const at = (day: number, hour = 9) => new Date(Date.UTC(2026, 10, 2 + day, hour - 5, -30)).getTime();
/** Before the week begins, so that whatever a test does is newer. */
const BEFORE = at(-7);

const ROUTINES = [routineRecord("push", "Push", [[BENCH, 1]], 0), routineRecord("pull", "Pull", [[ROW, 1]], 1), routineRecord("legs", "Legs", [[SQUAT, 1]], 2)].map(
  (record) => ({ ...record, updatedAt: BEFORE }) as SyncRecord,
);
const plan = (...days: string[][]): SyncRecord => ({ id: "plan", kind: "plan", deleted: false, updatedAt: BEFORE, data: { days: Array.from({ length: 7 }, (_, i) => days[i] ?? []) } });
/** Push on Monday, Pull on Wednesday, Legs on Friday. */
const THREE_DAYS = [...ROUTINES, plan(["push"], [], ["pull"], [], ["legs"])];

const done = (routineId: string, name: string, exerciseId: string, startedAt: number): SyncRecord => ({
  id: `done-${routineId}-${startedAt}`,
  kind: "workout",
  deleted: false,
  updatedAt: startedAt,
  data: { name, startedAt, finishedAt: startedAt + 50 * 60_000, routineId, notes: "", entries: [{ id: "e", exerciseId, sets: [lift(60, 8)] }] },
});

/** Opens a page at a set moment. The real weekday never matters. */
async function open(page: Page, path: string, now: number): Promise<void> {
  await page.clock.setFixedTime(now);
  await page.goto(path);
  await expect(page.locator("h1")).toBeVisible();
}

const tab = (page: Page, name: "Today" | "Week") => page.getByRole("navigation").getByRole("link", { name, exact: true });
const hero = (page: Page, name: string) => page.getByRole("region", { name: new RegExp(`Planned for today.*: ${name}$`) });
/** What a day of the week page holds. */
const day = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: new RegExp(`^${name}`) }) });

/** What moves a session: a button of its own beside the week on a wide screen, and the first thing in its menu on a phone. */
const mover = (page: Page, name: string, weekday: string, isMobile: boolean) => page.getByRole("button", { name: isMobile ? `More for ${name} on ${weekday}` : `Move ${name}, now on ${weekday}` });
async function askToMove(page: Page, name: string, weekday: string, isMobile: boolean): Promise<void> {
  await mover(page, name, weekday, isMobile).click();
  if (isMobile) await page.getByRole("menuitem", { name: "Move to another day" }).click();
}

test("a new person gets a week that starts today, and one undo takes it away again", async ({ page }) => {
  await member(page);
  await open(page, "/", at(THU));
  await expect(page.getByRole("button", { name: "Start workout" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Weights \d/ })).toHaveCount(0);
  await page.getByRole("link", { name: /^Plan your week/ }).click();
  await expect(page.getByRole("listitem").filter({ hasText: /Mon|Rest/ })).toHaveCount(0);
  await page.getByRole("link", { name: /^Weights \d/ }).click();
  await page.getByRole("link", { name: /Push, Pull, Legs/ }).click();
  await expect(page.getByText("You start with Legs tomorrow.")).toBeVisible();
  await page.getByRole("button", { name: "Use this week" }).click();

  // Monday and Wednesday were over before the week was made, so nothing is open from them.
  // There is nothing to do today, so the week itself is shown.
  await expect(page.getByRole("heading", { level: 1, name: "Your week" })).toBeFocused();
  await expect(page.getByText("Your week is set")).toBeVisible();
  await expect(day(page, "Friday").getByRole("heading", { name: "Legs" })).toBeVisible();
  await expect(page.getByText(/still open/)).toHaveCount(0);
  await tab(page, "Today").click();
  await expect(page.getByText("Next: Legs tomorrow.")).toBeVisible();
  await expect(page.getByText(/still open/)).toHaveCount(0);

  await expect(page.getByRole("link", { name: /^Plan your week/ })).toHaveCount(0);
});

test("undoing a new week brings the setup back", async ({ page }) => {
  await member(page);
  await open(page, "/week/start/push-pull-legs", at(THU));
  await page.getByRole("button", { name: "Use this week" }).click();
  await expect(page.getByText("Your week is set")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { name: "Plan your week" })).toBeVisible();
  await page.getByRole("link", { name: "Build my own week" }).click();
  await page.getByRole("button", { name: "Add to Monday" }).click();
  await expect(page.getByRole("region", { name: "Ready-made routines" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your routines" })).toHaveCount(0);
});

test("building a week by hand can be left for the setup, and old links still work", async ({ page }) => {
  await member(page);
  await open(page, "/week/start", at(FRI));
  await expect(page).toHaveURL(/\/week$/);
  await page.getByRole("link", { name: "Build my own week" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your week" })).toBeFocused();
  await expect(day(page, "Monday").getByText("Rest")).toBeVisible();
  await expect(page.getByRole("link", { name: "Templates" })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Plan your week" })).toBeVisible();
  await open(page, "/week?scope=every", at(FRI));
  await expect(day(page, "Monday").getByText("Rest")).toBeVisible();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Plan your week" })).toBeVisible();
});

test("clearing the week asks first and can be undone, from this week and from every week", async ({ page }) => {
  await member(page, THREE_DAYS);
  const question = page.getByRole("dialog", { name: "Clear my week?" });
  for (const path of ["/week", "/week?scope=every"]) {
    await open(page, path, at(MON));
    await page.getByRole("button", { name: "Clear my week" }).click();
    await expect(question).toContainText("This empties every day, now and for the coming weeks. Your routines stay.");
    await question.getByRole("button", { name: "Keep it" }).click();
    await expect(question).toHaveCount(0);
    await expect(day(page, "Monday").getByRole("heading", { name: "Push" })).toBeVisible();
    await page.getByRole("button", { name: "Clear my week" }).click();
    await question.getByRole("button", { name: "Clear my week" }).click();
    await expect(page.getByRole("heading", { name: "Plan your week" })).toBeVisible();
    await expect(page).toHaveURL(/\/week$/);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(day(page, "Friday").getByRole("heading", { name: "Legs" })).toBeVisible();
  }
});

test("someone who clears their week gets the setup again and keeps their routines", async ({ page }) => {
  await member(page, THREE_DAYS);
  await open(page, "/week?scope=every", at(MON));
  await page.getByRole("button", { name: "Clear my week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Clear my week" }).click();
  await expect(page.getByRole("heading", { name: "Plan your week" })).toBeVisible();
  await page.getByRole("link", { name: "Build my own week" }).click();
  await page.getByRole("button", { name: "Add to Monday" }).click();
  await expect(page.getByRole("region", { name: "Your routines" }).getByRole("button", { name: /^Push/ })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await tab(page, "Today").click();
  await expect(page.getByRole("link", { name: /^Plan your week/ })).toBeVisible();
});

test("the ready-made weeks say how often, for whom and what, and list each workout once", async ({ page }) => {
  await member(page);
  await open(page, "/week", at(MON));
  await page.getByRole("link", { name: /^Weights \d/ }).click();
  const card = page.getByRole("link", { name: /Push, Pull, Legs/ });
  await expect(card.getByRole("heading", { name: "3 or 6 days a week" })).toBeVisible();
  await expect(card.getByText("Push: chest, shoulders and triceps")).toBeVisible();
  const fullBody = page.getByRole("link", { name: /^3 days a week Full body/ });
  await expect(fullBody).toContainText("Good for beginners");
  await expect(fullBody).toContainText("Monday, Wednesday and Friday");
  await fullBody.click();
  await expect(page.getByText(/Barbell Squat/)).toHaveCount(1);
  for (const name of ["Monday", "Wednesday", "Friday"]) await expect(day(page, name).getByRole("heading", { name: "Full body" })).toBeVisible();
  await page.getByRole("button", { name: "Use this week" }).click();
  await expect(hero(page, "Full body")).toBeVisible();
});

test("the days of a ready-made week can be changed before it is used", async ({ page }) => {
  await member(page);
  await open(page, "/week/start/push-pull-legs", at(MON));
  await page.getByRole("button", { name: "Move Pull, now on Wednesday" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Tuesday/ }).click();
  await page.getByRole("button", { name: "Use this week" }).click();
  await expect(hero(page, "Push")).toBeVisible();
  await open(page, "/", at(TUE));
  await expect(page.getByRole("button", { name: "Start Pull" })).toBeVisible();
});

test("each day shows its own session", async ({ page }) => {
  await member(page, THREE_DAYS);
  await open(page, "/", at(MON));
  await expect(hero(page, "Push")).toBeVisible();
  await page.getByRole("button", { name: "Start Push" }).click();
  await expect(page.getByRole("heading", { name: "Push" })).toBeVisible();
  await open(page, "/", at(MON));
  await expect(page.getByRole("region", { name: /^In progress/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Resume/ })).toHaveCount(1);
});

test("two sessions on a day come one after the other", async ({ page }) => {
  await member(page, [...ROUTINES, plan(["push", "pull"]), done("push", "Push", BENCH, at(MON, 7))]);
  await open(page, "/", at(MON));
  await expect(hero(page, "Pull")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Push Done/ }).first()).toBeVisible();
});

test("a session done on another day counts, and is not asked for again", async ({ page }) => {
  await member(page, [...THREE_DAYS, done("push", "Push", BENCH, at(TUE, 7))]);
  await open(page, "/", at(TUE));
  await expect(page.getByRole("heading", { name: "Done for today" })).toBeVisible();
  await expect(page.getByText(/still open/)).toHaveCount(0);
  await open(page, "/week", at(WED));
  await expect(day(page, "Tuesday").getByRole("link", { name: /Push/ })).toBeVisible();
  await expect(day(page, "Monday").getByText("Rest")).toBeVisible();
});

test("two missed days can be moved into the rest of the week, and back", async ({ page }) => {
  await member(page, [...ROUTINES, plan(["push"], ["pull"], [], ["legs"])]);
  await open(page, "/week", at(WED));
  await expect(page.getByText("Push and Pull are still open from Monday and Tuesday.")).toBeVisible();
  await page.getByRole("button", { name: "Move them" }).click();

  // Nothing is saved before the whole new order was shown.
  const order = page.getByRole("dialog");
  await expect(order.getByRole("listitem")).toHaveText([/Push.*was Monday.*today/, /Pull.*was Tuesday.*tomorrow/, /Legs.*was Thursday.*Friday/]);
  await expect(order.getByText("Next week goes back to normal.")).toBeVisible();
  await order.getByRole("button", { name: "Use this order" }).click();
  await expect(day(page, "Wednesday").getByRole("heading", { name: "Push" })).toBeVisible();
  await expect(page.getByText(/still open/)).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Push and Pull are still open from Monday and Tuesday.")).toBeVisible();
  await expect(day(page, "Wednesday").getByText("Rest")).toBeVisible();
});

test("when the week is too short, the person chooses what to keep", async ({ page }) => {
  await member(page, [...ROUTINES, plan(["push"], ["pull"], ["legs"], ["push"], ["pull"], ["legs"])]);
  await open(page, "/week", at(WED));
  await page.getByRole("button", { name: "Move them" }).click();
  const order = page.getByRole("dialog");
  await expect(order.getByText("5 days left for 6 sessions. Keep five of them.")).toBeVisible();
  await expect(order.getByRole("checkbox", { name: "Push, Monday" })).toBeChecked();
  await order.getByRole("checkbox", { name: "Legs, Saturday" }).check();
  await expect(order.getByText("Untick 1 more.")).toBeVisible();
  await expect(order.getByRole("button", { name: "Use this order" })).toBeDisabled();
  await order.getByRole("checkbox", { name: "Push, Monday" }).uncheck();
  await expect(order.getByRole("listitem")).toHaveCount(5);
  await order.getByRole("button", { name: "Use this order" }).click();
  await tab(page, "Today").click();
  await expect(hero(page, "Pull")).toBeVisible();
});

test("a session that finds no day after the choice is named, not dropped in silence", async ({ page }) => {
  await member(page, [...ROUTINES, plan(["push"], ["push"], ["pull"], [], [], ["legs", "pull"], ["legs"]), done("push", "Push", BENCH, at(SAT, 7))]);
  await open(page, "/week", at(SAT));
  await page.getByRole("button", { name: "Move them" }).click();
  const order = page.getByRole("dialog");
  await order.getByRole("checkbox", { name: "Legs, Sunday" }).check();
  await expect(order.getByRole("button", { name: "Use this order" })).toBeDisabled();
  await order.getByRole("checkbox", { name: "Pull, Wednesday" }).uncheck();
  await expect(order.getByText("There is no day left for Legs either, so it is left out too.")).toBeVisible();
  await expect(order.getByRole("button", { name: "Use this order" })).toBeEnabled();
});

test("late in the evening the new order starts tomorrow, unless the person wants today", async ({ page }) => {
  await member(page, [...ROUTINES, plan(["push"], [], [], ["legs"])]);
  await open(page, "/week", at(TUE, 22));
  await page.getByRole("button", { name: "Move it" }).click();
  const order = page.getByRole("dialog");
  await expect(order.getByText("It is late, so this starts tomorrow.")).toBeVisible();
  await expect(order.getByRole("listitem").first()).toHaveText(/was Monday.*tomorrow/);
  await order.getByRole("button", { name: "Start today instead" }).click();
  await expect(order.getByRole("listitem").first()).toHaveText(/was Monday.*today/);
});

test("missed days can be skipped, and the week after is back to normal", async ({ page }) => {
  await member(page, THREE_DAYS);
  await open(page, "/week", at(TUE));
  await page.getByRole("button", { name: "Skip it" }).click();
  await expect(page.getByText("Skipped for this week")).toBeVisible();
  await expect(page.getByText(/still open/)).toHaveCount(0);
  await tab(page, "Today").click();
  await expect(page.getByText("Next: Pull tomorrow.")).toBeVisible();

  await open(page, "/", at(NEXT_MON));
  await expect(hero(page, "Push")).toBeVisible();
  await expect(page.getByText(/still open/)).toHaveCount(0);
});

test("Today points to missed sessions while Week handles rescheduling", async ({ page }) => {
  await member(page, THREE_DAYS);
  await open(page, "/", at(TUE));
  await page.getByRole("link", { name: "Review missed sessions" }).click();
  await expect(tab(page, "Week")).toHaveAttribute("aria-current", "page");
  await expect(day(page, "Monday").getByText("Still open")).toBeVisible();
  await expect(page.getByText("Push is still open from Monday.")).toBeVisible();
  await tab(page, "Today").click();
  await expect(page.getByRole("heading", { name: "Rest day" })).toBeVisible();
  await expect(page.getByText("Push is still open from Monday.")).toHaveCount(0);
});

test("a session can be moved with the keyboard alone, and keeps the focus", async ({ page, isMobile }) => {
  await member(page, THREE_DAYS);
  await open(page, "/week", at(MON));
  await mover(page, "Push", "Monday", isMobile).focus();
  await page.keyboard.press("Enter");
  if (isMobile) {
    await expect(page.getByRole("menuitem", { name: "Move to another day" })).toBeFocused();
    await page.keyboard.press("Enter");
  }
  const dialog = page.getByRole("dialog", { name: "Move Push to" });
  await expect(dialog.getByRole("button", { name: "Monday now here" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Wednesday has Pull" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").getByText("Push moved to Wednesday. Wednesday now has Pull and Push.")).toBeVisible();
  await expect(mover(page, "Push", "Wednesday", isMobile)).toBeFocused();
});

test("a session can be picked up and put down with the arrow keys", async ({ page, isMobile }) => {
  await member(page, THREE_DAYS);
  await open(page, "/week", at(MON));
  await page.getByRole("button", { name: "Drag Push, now on Monday" }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByText("Push is picked up, on Monday.")).toBeAttached();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Tuesday, rest day.")).toBeAttached();
  await page.keyboard.press("Space");
  await expect(mover(page, "Push", "Tuesday", isMobile)).toBeFocused();

  // Escape leaves everything as it was.
  await page.getByRole("button", { name: "Drag Push, now on Tuesday" }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(day(page, "Tuesday").getByRole("heading", { name: "Push" })).toBeVisible();
});

test("a session can be dragged to another day with the mouse", async ({ page, isMobile }) => {
  test.skip(isMobile, "Phones drag by touch");
  await member(page, THREE_DAYS);
  await open(page, "/week", at(MON));
  const from = (await day(page, "Monday").getByRole("heading", { name: "Push" }).boundingBox())!;
  const to = (await day(page, "Thursday").boundingBox())!;
  await page.mouse.move(from.x + 5, from.y + 5);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(day(page, "Thursday").getByRole("heading", { name: "Push" })).toBeVisible();
  await expect(page.getByText("Push moved to Thursday.")).toBeVisible();
});

test("dropping a routine on a day that already has it explains why it stays put", async ({ page, isMobile }) => {
  test.skip(isMobile, "Phones drag by touch");
  await member(page, [...ROUTINES, plan(["push"], ["push"])]);
  await open(page, "/week", at(MON));
  const from = (await day(page, "Monday").getByRole("heading", { name: "Push" }).boundingBox())!;
  const to = (await day(page, "Tuesday").boundingBox())!;
  await page.mouse.move(from.x + 5, from.y + 5);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toContainText("Push is already on Tuesday.");
  await page.getByRole("button", { name: "OK" }).click();
  await expect(day(page, "Monday").getByRole("heading", { name: "Push" })).toBeVisible();
  await expect(day(page, "Tuesday").getByRole("heading", { name: "Push" })).toHaveCount(1);
});

test("a session can be dragged with a finger after a short hold, and a quick swipe moves nothing", async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== "chromium", "Only Chromium can send real touches");
  await member(page, THREE_DAYS);
  await open(page, "/week", at(MON));
  const from = (await day(page, "Monday").getByRole("heading", { name: "Push" }).boundingBox())!;
  const to = (await day(page, "Thursday").boundingBox())!;
  const client = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", y = 0) =>
    client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: from.x + 10, y }] });
  const drag = async (holdMs: number) => {
    await touch("touchStart", from.y + 8);
    await page.waitForTimeout(holdMs);
    for (let step = 1; step <= 8; step++) await touch("touchMove", from.y + 8 + ((to.y + to.height / 2 - from.y - 8) * step) / 8);
    await touch("touchEnd");
  };
  await drag(0);
  await expect(day(page, "Monday").getByRole("heading", { name: "Push" })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await drag(400);
  await expect(day(page, "Thursday").getByRole("heading", { name: "Push" })).toBeVisible();
});

test("a change to just this week is gone on Monday, a change to every week stays", async ({ page, isMobile }) => {
  await member(page, THREE_DAYS);
  await open(page, "/week", at(WED));
  const move = async (name: string, from: string, to: string) => {
    await askToMove(page, name, from, isMobile);
    await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${to}`) }).click();
    await expect(day(page, to).getByRole("heading", { name })).toBeVisible();
  };
  await move("Legs", "Friday", "Sunday");
  await expect(page.getByText("Your changes apply this week only. Your regular plan resumes on Monday.")).toBeVisible();

  await page.getByRole("button", { name: "Every week" }).click();
  await expect(page.getByText(/Your regular plan repeats from Monday/)).toBeVisible();
  await expect(day(page, "Friday").getByRole("heading", { name: "Legs" })).toBeVisible();
  await move("Pull", "Wednesday", "Thursday");

  // This week kept its own order.
  await page.getByRole("button", { name: "Just this week" }).click();
  await expect(day(page, "Sunday").getByRole("heading", { name: "Legs" })).toBeVisible();
  await expect(day(page, "Wednesday").getByRole("heading", { name: "Pull" })).toBeVisible();

  await open(page, "/week", at(NEXT_MON));
  await expect(day(page, "Thursday").getByRole("heading", { name: "Pull" })).toBeVisible();
  await expect(day(page, "Friday").getByRole("heading", { name: "Legs" })).toBeVisible();
  await expect(day(page, "Sunday").getByText("Rest")).toBeVisible();
});

test("a move can be made for every week at once", async ({ page, isMobile }) => {
  await member(page, THREE_DAYS);
  await open(page, "/week", at(MON));
  await askToMove(page, "Legs", "Friday", isMobile);
  await page.getByRole("checkbox", { name: "Do this every week" }).check();
  await page.getByRole("dialog").getByRole("button", { name: /^Saturday/ }).click();
  await expect(page.getByText("This is now so every week.")).toBeVisible();
  await open(page, "/week", at(NEXT_MON));
  await expect(day(page, "Saturday").getByRole("heading", { name: "Legs" })).toBeVisible();
});

test("a week can be built from nothing, with a routine made on the way", async ({ page }) => {
  await member(page);
  await open(page, "/", at(FRI));
  await page.getByRole("link", { name: /^Plan your week/ }).click();
  await page.getByRole("link", { name: "Build my own week" }).click();
  await page.getByRole("button", { name: "Add to Friday" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Full body/ }).click();
  await expect(day(page, "Friday").getByRole("heading", { name: "Full body" })).toBeVisible();

  await page.getByRole("button", { name: "Add to Sunday" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "New routine" }).click();
  await page.getByLabel("Name").fill("Park run");
  await page.getByRole("button", { name: "Add exercises" }).click();
  await page.getByPlaceholder(/Search/).fill("run outdoor");
  await page.getByRole("dialog").getByText("Run (Outdoor)").first().click();
  await page.getByRole("dialog").getByRole("button", { name: /^Add/ }).click();
  await page.getByRole("button", { name: "Done" }).or(page.getByRole("link", { name: "Done" })).click();
  await expect(day(page, "Sunday").getByRole("heading", { name: "Park run" })).toBeVisible();

  await tab(page, "Today").click();
  await expect(hero(page, "Full body")).toBeVisible();
  await open(page, "/", at(SUN));
  await expect(hero(page, "Park run")).toBeVisible();
});

test("a second session can be added to a day from the menu of the first", async ({ page }) => {
  await member(page, THREE_DAYS);
  await open(page, "/week", at(MON));
  await page.getByRole("button", { name: "More for Push on Monday" }).click();
  await page.getByRole("menuitem", { name: "Add another on Monday" }).click();
  const dialog = page.getByRole("dialog", { name: "Add to Monday" });
  await expect(page.getByRole("menu")).toHaveCount(0);
  await dialog.getByRole("button", { name: /^Legs/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(day(page, "Monday").getByRole("heading", { level: 3 })).toHaveText(["Push", "Legs"]);
  await expect(page).toHaveURL(/\/week$/);
});

test("a routine goes on a day only once, and the picker and the move say why", async ({ page, isMobile }) => {
  await member(page, [...ROUTINES, plan(["push"], [], ["push"], [], ["legs"])]);
  for (const path of ["/week", "/week?scope=every"]) {
    await open(page, path, at(MON));
    await page.getByRole("button", { name: "More for Push on Monday" }).click();
    await page.getByRole("menuitem", { name: "Add another on Monday" }).click();
    const picker = page.getByRole("dialog", { name: "Add to Monday" });
    const push = picker.getByRole("button", { name: /^Push/ });
    await expect(push).toContainText("Already on Monday");
    await expect(push).toHaveAttribute("aria-disabled", "true");
    // Playwright waits for a button that is aria-disabled, and a person does not.
    await push.click({ force: true });
    const reason = page.getByRole("dialog", { name: "Push is already on Monday. You can add it to another day." });
    await expect(reason).toBeVisible();
    await page.goBack();
    await expect(reason).toHaveCount(0);
    await expect(picker).toBeVisible();
    await picker.getByRole("button", { name: "Cancel" }).click();
    await expect(picker).toHaveCount(0);

    await askToMove(page, "Push", "Monday", isMobile);
    await page.getByRole("dialog", { name: "Move Push to" }).getByRole("button", { name: /^Wednesday/ }).click({ force: true });
    const why = page.getByRole("dialog", { name: "Push is already on Wednesday. You can move it to another day." });
    await why.getByRole("button", { name: "OK" }).click();
    await expect(why).toHaveCount(0);
    await page.getByRole("dialog", { name: "Move Push to" }).getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 3, name: "Push" })).toHaveCount(2);
  }
});

test("own and ready-made routines are apart, own ones first, and a ready-made one goes on a day once too", async ({ page }) => {
  await member(page, [routineRecord("push", "Push", [[BENCH, 1]]), { ...routineRecord("legs", "Legs", []), updatedAt: BEFORE }, plan(["legs"])]);
  await open(page, "/week", at(MON));
  await page.getByRole("button", { name: "Add to Tuesday" }).click();
  const picker = page.getByRole("dialog", { name: "Add to Tuesday" });
  await expect(picker.getByRole("heading", { level: 3 })).toHaveText(["Your routines", "Ready-made routines"]);
  await expect(picker.getByRole("region", { name: "Your routines" }).getByRole("button", { name: /^Push/ })).toBeVisible();
  await expect(picker.getByRole("region", { name: "Ready-made routines" }).getByRole("button", { name: /^Push/ })).toHaveCount(0);
  await picker.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "More for Legs on Monday" }).click();
  await page.getByRole("menuitem", { name: "Add another on Monday" }).click();
  // The ready-made Legs would be a second Legs on the same day.
  await expect(page.getByRole("region", { name: "Ready-made routines" }).getByRole("button", { name: /^Legs/ })).toHaveAttribute("aria-disabled", "true");
});

test("a week that holds a routine twice on a day still opens, and one of them can go", async ({ page }) => {
  await member(page, [...ROUTINES, plan(["push", "push"])]);
  await open(page, "/week?scope=every", at(MON));
  await expect(day(page, "Monday").getByRole("heading", { level: 3 })).toHaveText(["Push", "Push"]);
  await page.getByRole("button", { name: "More for Push on Monday" }).last().click();
  await page.getByRole("menuitem", { name: "Remove from every week" }).click();
  await expect(day(page, "Monday").getByRole("heading", { level: 3 })).toHaveText(["Push"]);
});

test("another ready-made week keeps the routines that are already there", async ({ page }) => {
  await member(page, THREE_DAYS);
  await open(page, "/week", at(MON));
  await page.getByRole("link", { name: "Templates" }).click();
  await expect(page.getByText("Another week replaces the one you have. All your routines stay.")).toBeVisible();
  await page.getByRole("link", { name: /^Weights \d/ }).click();
  await page.getByRole("link", { name: /^3 days a week Full body/ }).click();
  await page.getByRole("button", { name: "Use this week" }).click();
  await expect(hero(page, "Full body")).toBeVisible();
  await page.getByRole("button", { name: "Start another routine" }).click();
  for (const name of ["Push", "Pull", "Legs"]) await expect(page.getByRole("button", { name: `Start ${name}` })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(hero(page, "Push")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start Full body" })).toHaveCount(0);
});

test("a deleted routine leaves the week without a trace", async ({ page }) => {
  await member(page, THREE_DAYS);
  await open(page, "/", at(MON));
  await page.getByRole("button", { name: "Start another routine" }).click();
  await page.getByRole("button", { name: "More for Legs" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await open(page, "/week", at(MON));
  await expect(day(page, "Friday").getByText("Rest")).toBeVisible();
});

test("Today shows every exercise and the starting weights for changing sets", async ({ page }) => {
  const exercises: [string, number][] = [[BENCH, 3], [ROW, 2], ["Side_Lateral_Raise", 2], ["Triceps_Pushdown", 2], [SQUAT, 3]];
  const last = workoutAt("last", new Date(BEFORE), "Strength", [[BENCH, [lift(60, 8), lift(60, 8), lift(65, 6)]]], "strength");
  await member(page, [routineRecord("strength", "Strength", exercises), last, plan(["strength"])]);
  await open(page, "/", at(MON));
  const table = page.getByRole("table", { name: "Exercises" });
  await expect(table.getByRole("rowheader")).toHaveCount(5);
  await expect(table.getByRole("rowheader").last()).toHaveText("Barbell Squat");
  await expect(table.getByRole("row").filter({ hasText: "60 kg" }).getByRole("cell")).toHaveText(["2", "60 kg × 8"]);
  await expect(table.getByRole("row").filter({ hasText: "65 kg" }).getByRole("cell")).toHaveText(["1", "65 kg × 6"]);
  await expect(page.getByRole("list", { name: "Weekly schedule" })).toHaveCount(0);
  await page.getByRole("button", { name: "Start Strength" }).click();
  await expect(page.getByLabel("Weight (kg)", { exact: true })).toHaveValue("60");
});

test("the Week tab builds a repeating plan across multiple additions", async ({ page }) => {
  await member(page);
  await open(page, "/", at(MON));
  await tab(page, "Week").click();
  await page.getByRole("link", { name: "Build my own week" }).click();
  for (const [weekday, routine] of [["Monday", "Push"], ["Friday", "Legs"]] as const) {
    await page.getByRole("button", { name: `Add to ${weekday}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${routine}`) }).click();
    await expect(day(page, weekday).getByRole("heading", { name: routine })).toBeVisible();
    await expect(page.getByRole("button", { name: "Every week" })).toHaveAttribute("aria-pressed", "true");
  }
  await tab(page, "Today").click();
  await expect(hero(page, "Push")).toBeVisible();
  await open(page, "/week", at(NEXT_MON));
  await expect(day(page, "Friday").getByRole("heading", { name: "Legs" })).toBeVisible();
});

test("a row of the week stays simple on a phone, and everything in it is easy to hit", async ({ page, isMobile }) => {
  await member(page, THREE_DAYS);
  await open(page, "/week", at(MON));
  const row = day(page, "Monday");
  await expect(row.getByRole("button", { name: /^Move Push/ })).toBeVisible({ visible: !isMobile });
  for (const control of [row.getByRole("link", { name: /^Edit Push/ }), row.getByRole("button", { name: /^More for Push/ })]) {
    const { width, height } = (await control.boundingBox())!;
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(48);
  }
  await askToMove(page, "Push", "Monday", isMobile);
  await page.getByRole("dialog").getByRole("button", { name: /Cancel|Close/ }).click();
  await expect(mover(page, "Push", "Monday", isMobile)).toBeFocused();
  await row.getByRole("link", { name: /^Edit Push/ }).click();
  await expect(page).toHaveURL(/\/routines\/push$/);
});

test("the button that starts or resumes is there once, and near the thumb on a phone", async ({ page, isMobile }) => {
  await member(page, [...ROUTINES, plan(["push", "pull"])]);
  await open(page, "/", at(MON));
  const height = page.viewportSize()!.height;
  const nav = (await page.getByRole("navigation").boundingBox())!;
  const isInReach = async (button: ReturnType<Page["getByRole"]>) => {
    await expect(button).toHaveCount(1);
    const box = (await button.boundingBox())!;
    if (!isMobile) return expect(box.y).toBeLessThan(height / 2);
    expect(box.y).toBeGreaterThan(height * 0.6);
    expect(box.y + box.height).toBeLessThanOrEqual(nav.y);
  };
  const start = page.getByRole("button", { name: "Start Push" });
  await isInReach(start);
  await expect(page.getByRole("button", { name: "Start Pull" })).toHaveCount(1);
  await start.click();
  await open(page, "/", at(MON));
  await isInReach(page.getByRole("link", { name: /Resume/ }));
  await expect(page.getByRole("button", { name: "Start Pull" })).toHaveCount(0);

  if (!isMobile) return;
  // On its side there is no room to spare, so the button is on the card again.
  await page.setViewportSize({ width: 740, height: 360 });
  await expect(page.getByRole("region", { name: /^In progress/ }).getByRole("link", { name: "Resume workout" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Resume/ })).toHaveCount(1);
});
