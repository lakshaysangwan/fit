import type { Page } from "@playwright/test";
import { lift, member, pastWorkout, routineRecord, settled } from "./helpers.ts";
import { expect, test } from "./test.ts";

const BENCH = "Barbell_Bench_Press_-_Medium_Grip";
const SQUAT = "Barbell_Squat";
const RUN = "Running_Outdoor";
const PUSH = routineRecord("push", "Push", [[BENCH, 3], [SQUAT, 3], ["Plank", 2], [RUN, 1]]);

const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const search = (page: Page) => page.getByRole("searchbox", { name: "Search exercises" });
/** The names of the exercises, from top to bottom. */
const order = (page: Page) => page.getByRole("list", { name: "Exercises in order" }).getByRole("heading");
const countOf = (page: Page, name: string) => page.getByRole("group", { name: new RegExp(`^Number of .* of ${name}$`) });

/** What the server has for a routine, once the app has sent it there. */
async function savedRoutines(page: Page): Promise<unknown[]> {
  const { records } = (await (await page.request.get("/api/sync")).json()) as { records: { kind: string; deleted: boolean; data: { name: string } }[] };
  return records.filter((r) => r.kind === "routine" && !r.deleted).map((r) => r.data.name);
}

test("search understands what people call things, and back from creating keeps the choice", async ({ page }) => {
  await member(page);
  await page.goto("/routines/new");
  await button(page, "Add exercises").click();
  await expect(button(page, "Choose exercises")).toBeDisabled();

  await search(page).fill("ohp");
  await page.getByRole("button", { name: /^Overhead Press/ }).click();
  await search(page).fill("running");
  await expect(page.getByRole("dialog").getByRole("listitem").first()).toContainText("Run (Outdoor)");
  await expect(page.getByRole("button", { name: /Crunch/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^Run \(Outdoor\)/ }).click();
  await expect(button(page, "Add 2 exercises")).toBeEnabled();

  await search(page).fill("zumba");
  await button(page, "Create “zumba”").click();
  await expect(page.getByRole("dialog", { name: "Create exercise" }).getByLabel("Name")).toHaveValue("zumba");
  await page.goBack();
  await expect(heading(page, "Create exercise")).toBeHidden();
  await expect(button(page, "Add 2 exercises")).toBeVisible();

  await button(page, "Create “zumba”").click();
  await page.getByRole("radio", { name: /^Time/ }).check();
  await button(page, "Create").click();
  await expect(page.getByRole("button", { name: /^zumba/ })).toHaveAttribute("aria-pressed", "true");
  await button(page, "Add 3 exercises").click();
  await expect(order(page)).toHaveText(["Overhead Press", "Run (Outdoor)", "zumba"]);
  await expect(countOf(page, "Run \\(Outdoor\\)")).toContainText("1 run");
  await expect(countOf(page, "Overhead Press")).toContainText("3 sets");
});

test("the picker starts with what was done lately", async ({ page }) => {
  await member(page, [pastWorkout("old", 3, "Arms", [["Zottman_Curl", [lift(10, 10)]]])]);
  await page.goto("/routines/new?sheet=add");
  await expect(page.getByRole("region", { name: "Done lately" })).toContainText("Zottman Curl");
  await button(page, "Chest").click();
  await expect(page.getByRole("region", { name: "Done lately" })).toBeHidden();
  await expect(page.getByRole("button", { name: /^Barbell Bench Press/ })).toBeVisible();

  // A filter that is still on must not make a search look empty.
  await search(page).fill("squat");
  await expect(page.getByText("Nothing in Chest matches.")).toBeVisible();
  await button(page, "Search all exercises").click();
  await expect(page.getByRole("button", { name: /^Barbell Squat Quadriceps/ })).toBeVisible();
});

test("the order can be changed with the keyboard and from the menu", async ({ page }) => {
  await member(page, [PUSH]);
  await page.goto("/routines/push");
  const handle = button(page, "Move Plank");
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(page.getByText("Holding Plank, 3 of 4.")).toBeAttached();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("Holding Plank, 2 of 4.")).toBeAttached();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("Holding Plank, 1 of 4.")).toBeAttached();
  await page.keyboard.press("Space");
  await expect(order(page)).toHaveText(["Plank", "Barbell Bench Press", "Barbell Squat", "Run (Outdoor)"]);

  await button(page, "Options for Run (Outdoor)").click();
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await expect(order(page)).toHaveText(["Plank", "Barbell Bench Press", "Run (Outdoor)", "Barbell Squat"]);
  await settled(page);
  await page.reload();
  await expect(order(page)).toHaveText(["Plank", "Barbell Bench Press", "Run (Outdoor)", "Barbell Squat"]);
});

test("dragging the handle moves an exercise", async ({ page }) => {
  await member(page, [PUSH]);
  await page.goto("/routines/push");
  const from = (await button(page, "Move Barbell Bench Press").boundingBox())!;
  const to = (await button(page, "Move Plank").boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 60, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 + 6, { steps: 10 });
  await expect(page.getByText("Holding Barbell Bench Press, 3 of 4.")).toBeAttached();
  await page.mouse.up();
  await expect(order(page)).toHaveText(["Barbell Squat", "Plank", "Barbell Bench Press", "Run (Outdoor)"]);
});

test("undo puts back only the removed exercise", async ({ page }) => {
  await member(page, [PUSH]);
  await page.goto("/routines/push");
  await button(page, "Options for Barbell Squat").click();
  await page.getByRole("menuitem", { name: "Remove exercise" }).click();
  await expect(order(page)).toHaveText(["Barbell Bench Press", "Plank", "Run (Outdoor)"]);
  await expect(button(page, "Options for Plank")).toBeFocused();

  await button(page, "More sets of Barbell Bench Press").click();
  await expect(countOf(page, "Barbell Bench Press")).toContainText("4 sets");
  await button(page, "Undo").click();
  await expect(order(page)).toHaveText(["Barbell Bench Press", "Barbell Squat", "Plank", "Run (Outdoor)"]);
  await expect(countOf(page, "Barbell Bench Press")).toContainText("4 sets");
});

test("a new routine is kept once it has an exercise, and survives a reload", async ({ page }) => {
  await member(page);
  await page.goto("/");
  await settled(page);
  await page.goto("/routines/new");
  await page.getByLabel("Name").fill("Leg day");
  await button(page, "Done").click();
  await expect(page.getByText(/^Nothing was saved/)).toBeVisible();
  await expect(heading(page, "Today")).toBeVisible();
  await expect(page.getByText("Leg day")).toHaveCount(0);

  await settled(page);
  await page.goto("/routines/new");
  await page.getByLabel("Name").fill("Leg day");
  await button(page, "Add exercises").click();
  await page.getByRole("button", { name: /^Barbell Squat/ }).click();
  await button(page, "Add 1 exercise").click();
  await expect(order(page)).toHaveText(["Barbell Squat"]);
  await settled(page);
  await page.reload();
  await expect(page.getByLabel("Name")).toHaveValue("Leg day");
  await expect(async () => expect(await savedRoutines(page)).toEqual(["Leg day"])).toPass();

  // Emptied again, it goes away by itself.
  await button(page, "Options for Barbell Squat").click();
  await page.getByRole("menuitem", { name: "Remove exercise" }).click();
  await expect(button(page, "Add exercises")).toBeFocused();
  await expect(async () => expect(await savedRoutines(page)).toEqual([])).toPass();
});

test("done goes back to where the person came from, and a deleted routine can be brought back", async ({ page }) => {
  await member(page, [PUSH]);
  await page.goto("/routines/push?from=/settings");
  await button(page, "Done").click();
  await expect(page).toHaveURL("/settings");
  await settled(page);

  // Another site in the address is ignored.
  await page.goto("about:blank");
  await page.goto("/routines/push?from=//example.com");
  await expect(page.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/");

  await button(page, "Delete routine").click();
  await expect(page.getByText("Push deleted")).toBeVisible();
  await button(page, "Undo").click();
  await expect(async () => expect(await savedRoutines(page)).toEqual(["Push"])).toPass();
  await settled(page);
  await page.goto("/routines/push");
  await expect(order(page)).toHaveCount(4);
});

test("a routine that is gone says so", async ({ page }) => {
  await member(page);
  await page.goto("/routines/nothing-here");
  await expect(heading(page, "This routine was deleted")).toBeVisible();
});

test("the page with all routines is reached from Week and Today, and makes, edits and deletes them", async ({ page }) => {
  await member(page, [PUSH]);
  await page.goto("/week");
  await page.getByRole("link", { name: "Routines", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Routines" })).toBeVisible();
  const list = page.getByRole("list", { name: "Your routines" });
  await expect(list.getByRole("link", { name: /^Push/ })).toContainText("4 exercises");

  await list.getByRole("link", { name: /^Push/ }).click();
  await page.getByLabel("Name").fill("Push day");
  await button(page, "Done").click();
  await expect(page).toHaveURL(/\/routines$/);
  await expect(list.getByRole("link", { name: /^Push day/ })).toBeVisible();

  await page.getByRole("link", { name: "New routine" }).click();
  await page.getByLabel("Name").fill("Core");
  await button(page, "Add exercises").click();
  await page.getByPlaceholder(/Search/).fill("plank");
  await page.getByRole("dialog").getByRole("button", { name: /^Plank/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
  await button(page, "Done").click();
  await expect(list.getByRole("link", { name: /^Core/ })).toContainText("1 exercise");

  await button(page, "More for Core").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await button(page, "Undo").click();
  await expect(list.getByRole("listitem")).toHaveCount(2);

  await page.goto("/");
  await page.getByRole("link", { name: "Edit routines" }).click();
  await expect(page).toHaveURL(/\/routines$/);
});
