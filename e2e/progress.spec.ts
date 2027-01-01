import type { Locator, Page } from "@playwright/test";
import type { SyncRecord } from "../shared/schemas.ts";
import { dayOf, fastRun, lift, member, pastWorkout, routineRecord, run, workoutAt } from "./helpers.ts";
import { expect, test } from "./test.ts";

const SQUAT = "Barbell_Squat";
const OUTDOOR = "Running_Outdoor";
const TREADMILL = "Running_Treadmill";

/** Two whole months. In the later one: two runs, one of them in three parts on a treadmill, and a heavier squat. */
const TWO_MONTHS: SyncRecord[] = [
  workoutAt("run-before", dayOf(2, 6), "Morning run", [[OUTDOOR, [run(6, 36)]]]),
  workoutAt("legs-before", dayOf(2, 13), "Legs", [[SQUAT, [lift(80, 5), lift(80, 5)]]]),
  workoutAt("run", dayOf(1, 5), "Morning run", [[OUTDOOR, [run(5, 30)]]]),
  workoutAt("parts", dayOf(1, 12), "Intervals", [[TREADMILL, [run(1.5, 9), fastRun(1, 4.5, 14), run(1.5, 10.5)]]]),
  workoutAt("legs", dayOf(1, 20), "Legs", [[SQUAT, [lift(100, 5), lift(100, 5)]]]),
];
const inMiles: SyncRecord = { id: "settings", kind: "settings", deleted: false, updatedAt: Date.now(), data: { weightUnit: "lb", distanceUnit: "mi", restS: 90 } };

const shown = (locator: Locator) => locator.filter({ visible: true });
const tile = (page: Page, label: string) => shown(page.getByRole("group", { name: "What the chart shows" })).last().getByRole("button", { name: new RegExp(`^${label}`) });
/** Months open on the latest one with a workout. On a wide screen the list has a control of its own, and both follow the last choice. */
async function toLastMonth(page: Page): Promise<void> {
  await shown(page.getByRole("button", { name: "Month", exact: true })).last().click();
  await expect(shown(page.getByText(monthName(1), { exact: true })).last()).toBeVisible();
}
const monthName = (ago: number) => dayOf(ago, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const dateField = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

test("a month adds up, runs in parts count once, and it is compared with the month before", async ({ page }) => {
  await member(page, TWO_MONTHS);
  await page.goto("/progress/running");
  await toLastMonth(page);
  await expect(tile(page, "Distance")).toContainText(/9 km.*\+3 km/);
  await expect(tile(page, "Runs")).toContainText(/2.*\+1/);
  await expect(tile(page, "Time")).toContainText(/54 min/);
  await expect(tile(page, "Average pace")).toContainText(/6:00 \/km.*Same/);
  await expect(tile(page, "Longest distance")).toContainText("5 km");
  await expect(tile(page, "Top speed")).toContainText("14 km/h");
  const places = page.getByRole("region", { name: "Where you ran" });
  await expect(places).toContainText(/Outdoors1 run5 km/);
  await expect(places).toContainText(/Treadmill1 run4 km/);
});

test("the chosen month stays when going from one exercise to another and back", async ({ page, isMobile }) => {
  test.skip(!isMobile, "side by side, the newest one is already open, so a step back leaves the page");
  await member(page, TWO_MONTHS);
  await page.goto("/progress");
  // It opens on that month by itself. Going there by hand is what makes it a choice for the other screens too.
  await page.getByRole("button", { name: "Previous month" }).click();
  await page.getByRole("button", { name: "Next month" }).click();
  await shown(page.getByRole("link", { name: /^Barbell Squat/ })).click();
  await expect(page.getByRole("heading", { level: 1, name: "Barbell Squat" })).toBeVisible();
  await expect(tile(page, "Heaviest weight")).toContainText(/100 kg.*\+20 kg/);
  await expect(tile(page, "Total weight lifted")).toContainText(/1,000 kg.*\+200 kg/);
  await page.goBack();
  await shown(page.getByRole("link", { name: /^Running/ })).click();
  await expect(tile(page, "Distance")).toContainText("9 km");
});

test("progress opens on the latest month with a workout, and the empty one after it can still be seen", async ({ page }) => {
  await member(page, TWO_MONTHS);
  await page.goto("/progress");
  const list = shown(page.getByRole("heading", { name: "Progress" })).locator("../../..");
  await expect(list.getByRole("status").filter({ hasText: monthName(1) })).toBeVisible();
  await expect(list.getByText(/^No workouts/)).toHaveCount(0);
  await list.getByRole("button", { name: "Next month" }).click();
  await expect(list.getByText("No workouts this month.")).toBeVisible();
  await page.reload();
  await expect(list.getByText("No workouts this month.")).toBeVisible();
});

test("distances and speeds are in miles for someone who chose miles", async ({ page }) => {
  await member(page, [...TWO_MONTHS, inMiles]);
  await page.goto("/progress/running");
  await toLastMonth(page);
  await expect(tile(page, "Distance")).toContainText("5.59 mi");
  await expect(tile(page, "Average pace")).toContainText("9:39 /mi");
  await expect(tile(page, "Top speed")).toContainText("8.7 mph");
});

test("a top speed nobody entered is not guessed from the average", async ({ page }) => {
  await member(page, [pastWorkout("run", 0, "Run", [[OUTDOOR, [run(5, 30)]]])]);
  await page.goto("/progress/running");
  await expect(shown(page.getByText("All time", { exact: true }))).toBeVisible();
  await expect(tile(page, "Distance")).toContainText("5 km");
  await expect(tile(page, "Top speed")).toContainText("None entered");
  await expect(page.getByText(/only give an average/)).toBeVisible();
});

test("the chart can be read with the keyboard", async ({ page }) => {
  await member(page, TWO_MONTHS);
  await page.goto("/progress/running");
  await toLastMonth(page);
  const chart = page.getByRole("img", { name: /^Chart of distance/ }).last();
  await chart.focus();
  await chart.press("End");
  for (let day = new Date(dayOf(0, 0)).getDate(); day > 12; day--) await chart.press("ArrowLeft");
  await expect(page.getByText(/^Distance, .*\b12 /).locator("..")).toContainText("4 km");
});

test("moving a workout to another day changes its month", async ({ page }) => {
  await member(page, TWO_MONTHS);
  await page.goto("/history/legs");
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: "Details" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Leg day");
  await dialog.getByLabel("Date").fill("");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Choose a date")).toBeVisible();
  await dialog.getByLabel("Date").fill(dateField(dayOf(2, 20)));
  await dialog.getByLabel("Length in minutes").fill("75");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Leg day" })).toBeVisible();
  await expect(shown(page.getByText(/20 .*12:00 pm · 1 h 15 min/))).toBeVisible();
  await page.goto(`/progress/${SQUAT}`);
  await toLastMonth(page);
  await expect(page.getByText(/^No workouts in/).last()).toBeVisible();
  await page.getByRole("button", { name: /^Show / }).last().click();
  await expect(tile(page, "Workouts")).toContainText("2");
});

test("a forgotten workout is added with its own day", async ({ page }) => {
  await member(page, [routineRecord("legs", "Legs", [[SQUAT, 2]]), pastWorkout("old", 9, "Legs", [[SQUAT, [lift(80, 5), lift(80, 5)]]], "legs")]);
  await page.goto("/history");
  await page.getByRole("button", { name: "Add a past workout" }).click();
  const dialog = page.getByRole("dialog");
  const day = new Date(Date.now() - 3 * 86_400_000);
  await dialog.getByLabel("Date").fill(dateField(day));
  await dialog.getByLabel("Started at").fill("07:30");
  await dialog.getByRole("button", { name: "Add its sets" }).click();
  await page.getByRole("button", { name: "Log set 1" }).click();
  await expect(page.getByRole("button", { name: "Log set 2" })).toBeVisible();
  await expect(page.getByText(/^Rest/)).toHaveCount(0);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByText("1 set was not logged and is left out")).toBeVisible();
  await expect(shown(page.getByText(new RegExp(`\\b${day.getDate()} .*7:30 am`)))).toBeVisible();
  await page.goto("/history");
  await expect(shown(page.getByRole("link", { name: /Legs/ }))).toHaveCount(2);
});

test("a workout without sets is not kept in silence", async ({ page }) => {
  await member(page, [pastWorkout("old", 3, "Legs", [[SQUAT, [lift(80, 5)]]])]);
  await page.goto("/history/old");
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: /^Set 1, 80 kg/ }).click();
  await page.getByRole("button", { name: "Remove set 1" }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const question = page.getByRole("dialog", { name: "Delete this workout?" });
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(question).toBeHidden();
  await page.goBack();
  await question.getByRole("button", { name: "Delete workout" }).click();
  await expect(page.getByText("No workouts yet")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await shown(page.getByRole("link", { name: /Legs/ })).click();
  await expect(shown(page.getByText("80 kg × 5"))).toBeVisible();
});

test("a workout is saved as a routine once, and is not repeated during another one", async ({ page }) => {
  await member(page, [pastWorkout("old", 3, "Legs", [[SQUAT, [lift(80, 5)]]])]);
  await page.goto("/history/old");
  await page.getByRole("button", { name: "Save as routine" }).dblclick();
  await expect(page.getByRole("button", { name: "Save as routine" })).toBeHidden();
  await page.getByRole("button", { name: "Do it again" }).click();
  await expect(page.getByRole("button", { name: "Log set 1" })).toBeVisible();
  await page.goto("/history/old");
  await expect(page.getByRole("button", { name: "Do it again" })).toBeDisabled();
  await expect(page.getByText("finish your current workout first")).toBeVisible();
  const savedRoutines = async () => ((await (await page.request.get("/api/sync?since=0")).json()) as { records: SyncRecord[] }).records.filter(({ kind }) => kind === "routine").length;
  await expect.poll(savedRoutines).toBe(1);
});

test("a finished workout shows its figures and the record it broke", async ({ page }) => {
  await member(page, [pastWorkout("old", 3, "Legs", [[SQUAT, [lift(80, 5)]]])]);
  await page.goto("/history/old");
  await page.getByRole("button", { name: "Do it again" }).click();
  await page.getByLabel("Weight (kg)", { exact: true }).fill("85");
  await page.getByRole("button", { name: "Log set 1" }).click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Save workout" }).click();
  await expect(page.getByRole("heading", { name: "Workout saved" })).toBeVisible();
  const records = page.getByRole("list", { name: "New records" });
  await expect(records).toContainText(/New record.*85 kg.*Barbell Squat.*Heaviest weight/);
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page).toHaveURL("/");
});

test("the history can be narrowed to one routine", async ({ page }) => {
  await member(page, TWO_MONTHS);
  await page.goto("/history");
  await expect(shown(page.getByRole("link", { name: /Morning run/ }))).toHaveCount(2);
  await page.getByLabel("Which workouts to show").selectOption("Legs");
  await expect(shown(page.getByRole("link", { name: /Morning run/ }))).toHaveCount(0);
  await expect(shown(page.getByRole("link", { name: /Legs/ }))).toHaveCount(2);
  await page.getByLabel("Go to a month").selectOption({ index: 1 });
  await expect(shown(page.getByRole("link", { name: /Legs/ }))).toHaveCount(1);
});

test("the history is searched by exercise, together with the other filters", async ({ page }) => {
  await member(page, TWO_MONTHS);
  await page.goto("/history");
  const search = page.getByRole("searchbox", { name: "Search workouts and exercises" });
  await search.fill("squat");
  await expect(page.getByText("2 workouts found")).toBeVisible();
  await expect(shown(page.getByRole("link", { name: /Legs.*Barbell Squat/ }))).toHaveCount(2);
  await page.getByLabel("Which workouts to show").selectOption("Morning run");
  await expect(page.getByText("No Morning run workouts match “squat”.")).toBeVisible();
  await page.getByRole("button", { name: "Search all workouts" }).click();
  await expect(page.getByText("2 workouts found")).toBeVisible();
  await search.fill("zzz");
  await page.getByRole("button", { name: "Clear search" }).last().click();
  await expect(shown(page.getByRole("link", { name: /Legs|Morning run|Intervals/ }))).toHaveCount(5);
});

test("one step back after editing leaves the workout", async ({ page, isMobile }) => {
  test.skip(!isMobile, "side by side, the newest one is already open, so a step back leaves the page");
  await member(page, [pastWorkout("old", 3, "Legs", [[SQUAT, [lift(80, 5)]]])]);
  await page.goto("/history");
  await shown(page.getByRole("link", { name: /Legs/ })).first().click();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page).toHaveURL("/history/old");
  await page.goBack();
  await expect(page).not.toHaveURL(/edit/);
  await expect(shown(page.getByRole("heading", { name: "History" }))).toBeVisible();
});
