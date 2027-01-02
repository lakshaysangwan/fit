import type { Locator, Page } from "@playwright/test";
import type { SyncRecord, WorkoutSet } from "../shared/schemas.ts";
import { lift, member, pastWorkout, routineRecord, run } from "./helpers.ts";
import { expect, test } from "./test.ts";

const SQUAT = "Barbell_Squat";
const PULL_UP = "Pullups";
const LATERAL_RAISE = "Side_Lateral_Raise";
const RUN = "Running_Outdoor";
const TREADMILL = "Running_Treadmill";
const PLANK = "Plank";

const LEGS = pastWorkout("old", 3, "Legs", [[SQUAT, [lift(80, 5), lift(80, 5), lift(80, 5)]]]);
const SMALL_PHONE = { width: 360, height: 640 };
/** What the keyboard leaves of a small and of a large phone's screen. */
const ABOVE_KEYBOARD = { small: 400, large: 570 };

const weight = (page: Page) => page.getByLabel("Weight (kg)", { exact: true });
const reps = (page: Page) => page.getByLabel("Reps", { exact: true });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const row = (page: Page, name: string | RegExp) => page.getByRole("listitem").filter({ has: page.getByRole("button", { name }) });

/** Signs in with one workout in the past and starts it again, which fills in its numbers. */
async function again(page: Page, past: SyncRecord = LEGS, others: SyncRecord[] = []): Promise<void> {
  await member(page, [past, ...others]);
  await page.goto(`/history/${past.id}`);
  await button(page, "Do it again").click();
  await expect(page.getByRole("region", { name: "Log", exact: true })).toBeVisible();
}

/** Logs the set that is open and waits until the next one is ready. */
async function log(page: Page, name: string): Promise<void> {
  await button(page, `Log ${name}`).click();
  await expect(button(page, `Log ${name}`)).toBeHidden();
}

async function finish(page: Page): Promise<void> {
  await button(page, "Finish").click();
  await button(page, "Save workout").click();
  await expect(page).toHaveURL(/\/history\/.+/);
}

const pressMenuItem = async (page: Page, exercise: string, item: string) => {
  await button(page, `Options for ${exercise}`).click();
  await page.getByRole("menuitem", { name: item }).click();
};

test.describe("numbers that are right", () => {
  test("a raised weight is what the next set offers", async ({ page }) => {
    await again(page);
    await expect(weight(page)).toHaveValue("80");
    await button(page, /^Raise weight/).click();
    await expect(row(page, /^Set 1, 82.5 kg × 5, to do/)).toBeVisible();
    await log(page, "set 1");
    await expect(button(page, "Log set 2")).toBeVisible();
    await expect(weight(page)).toHaveValue("82.5");
    await log(page, "set 2");
    await expect(button(page, "Log set 3")).toBeVisible();
    await expect(weight(page)).toHaveValue("82.5");
  });

  test("a first-time user is told what to do, trains and sees the result", async ({ page }) => {
    await member(page, [routineRecord("full", "Full body", [[SQUAT, 3]])]);
    await page.goto("/");
    await button(page, "Start Full body").first().click();
    await expect(page.getByText("Not done yet")).toHaveCount(3);
    // The button says what is missing, and leads there.
    await button(page, "Enter weight and reps").click();
    await expect(weight(page)).toBeFocused();
    await weight(page).fill("62,5");
    await button(page, "Enter reps").click();
    await reps(page).fill("5");
    await log(page, "set 1");
    await expect(button(page, "Log set 2")).toBeVisible();
    await expect(weight(page)).toHaveValue("62.5");
    await expect(reps(page)).toHaveValue("5");
    await finish(page);
    await page.goto(`/progress/${SQUAT}`);
    await expect(page.getByText(/62\.5/).filter({ visible: true }).first()).toBeVisible();
  });

  test("a double tap logs one set", async ({ page }) => {
    await again(page);
    await button(page, "Log set 1").dblclick({ delay: 20 });
    await expect(button(page, "Log set 2")).toBeVisible();
    await expect(button(page, /^Set 1, .*, done/)).toBeVisible();
    await expect(button(page, /^Set 2, .*, to do/)).toBeVisible();
  });

  test("correcting an earlier set goes back to where it was left, and a set can be marked as not done", async ({ page }) => {
    await again(page, pastWorkout("old", 3, "Two", [[SQUAT, [lift(80, 5), lift(80, 5)]], [LATERAL_RAISE, [lift(10, 12)]]]));
    await log(page, "set 1");
    // The list moves to the next set first, and a tap in the middle of that would land beside the exercise.
    await expect(button(page, "Log set 2")).toBeVisible();
    await button(page, /^Lateral Raise/).click();
    await expect(weight(page)).toHaveValue("10");
    await button(page, /^Barbell Squat/).click();
    await button(page, /^Set 1, .*, done/).click();
    await reps(page).fill("6");
    await button(page, "Save changes").click();
    await expect(button(page, /^Set 1, 80 kg × 6, done/)).toBeVisible();
    await expect(button(page, "Log set 2")).toBeVisible();

    await button(page, /^Set 1, .*, done/).click();
    await button(page, "Mark as not done").click();
    await expect(button(page, /^Set 1, 80 kg × 6, to do/)).toBeVisible();
  });

  test("typing is never misread", async ({ page }) => {
    await again(page);
    await reps(page).click();
    await page.keyboard.type("8.5");
    await expect(button(page, /^Set 1, 80 kg × 8, to do/)).toBeVisible();
    // Tapping the field again selects it, so the next number replaces this one.
    await weight(page).click();
    await weight(page).click();
    await page.keyboard.type("37,5");
    await expect(button(page, /^Set 1, 37.5 kg × 8, to do/)).toBeVisible();
  });

  test("numbers that were not logged yet are still there after leaving the page", async ({ page }) => {
    await again(page);
    await weight(page).fill("77.5");
    await page.getByRole("link", { name: /^Back to Today/ }).click();
    await page.getByRole("link", { name: /Resume/ }).first().click();
    await expect(weight(page)).toHaveValue("77.5");
  });

  test("holding + goes on raising", async ({ page }) => {
    await again(page);
    await button(page, /^Raise reps/).hover();
    await page.mouse.down();
    await expect.poll(async () => Number(await reps(page).inputValue())).toBeGreaterThan(7);
    await page.mouse.up();
    const reached = await reps(page).inputValue();
    await page.waitForTimeout(300);
    await expect(reps(page)).toHaveValue(reached);
  });
});

test.describe("taking things back", () => {
  test("undo keeps the sets logged in the meantime", async ({ page }) => {
    await again(page, pastWorkout("old", 3, "Two", [[SQUAT, [lift(80, 5), lift(80, 5)]], [LATERAL_RAISE, [lift(10, 12)]]]));
    await pressMenuItem(page, "Lateral Raise", "Remove exercise");
    await expect(button(page, /^Lateral Raise/)).toBeHidden();
    await log(page, "set 1");
    await button(page, "Undo").click();
    await expect(button(page, /^Lateral Raise/)).toBeVisible();
    await expect(button(page, /^Set 1, .*, done/)).toBeVisible();
  });

  test("a removed set comes back at its place", async ({ page }) => {
    await again(page, pastWorkout("old", 3, "Legs", [[SQUAT, [lift(80, 5), lift(90, 3), lift(70, 8)]]]));
    await button(page, /^Set 2/).click();
    await button(page, "Remove set 2").click();
    await expect(button(page, /^Set 2, 70 kg/)).toBeVisible();
    await button(page, "Undo").click();
    await expect(button(page, /^Set 2, 90 kg/)).toBeVisible();
    await expect(button(page, /^Set 3, 70 kg/)).toBeVisible();
  });

  test("an exercise can be skipped for today, and done after all", async ({ page }) => {
    await again(page, pastWorkout("old", 3, "Two", [[SQUAT, [lift(80, 5)]], [LATERAL_RAISE, [lift(10, 12)]]]));
    await pressMenuItem(page, "Barbell Squat", "Skip for today");
    await expect(page.getByText("Skipped for today", { exact: true })).toBeVisible();
    await expect(weight(page)).toHaveValue("10");
    await log(page, "set 1");
    await expect(page.getByText("All sets done")).toBeVisible();
    await pressMenuItem(page, "Barbell Squat", "Do it after all");
    await expect(weight(page)).toHaveValue("80");
  });

  test("with nothing logged, cancelling asks first, and going back cancels nothing", async ({ page }) => {
    await again(page);
    const question = page.getByRole("dialog", { name: "Cancel this workout?" });
    await button(page, "Cancel").click();
    await question.getByRole("button", { name: "Keep going" }).click();
    await expect(question).toHaveCount(0);
    await button(page, "Cancel").click();
    await expect(question).toBeVisible();
    await page.goBack();
    await expect(question).toHaveCount(0);
    await expect(button(page, "Log set 1")).toBeVisible();

    await page.getByRole("link", { name: /^Back to Today/ }).click();
    await page.getByRole("link", { name: /Resume/ }).first().click();
    await button(page, "Cancel").click();
    await question.getByRole("button", { name: "Cancel workout" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: /Resume/ })).toHaveCount(0);
  });

  test("a workout without exercises closes without a question", async ({ page }) => {
    await member(page, [LEGS]);
    await page.goto("/");
    await button(page, "Start an empty workout").click();
    await button(page, "Cancel").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: /Resume/ })).toHaveCount(0);
  });

  test("the back button closes the menu or the sheet first", async ({ page }) => {
    await again(page);
    await button(page, "Options for Barbell Squat").click();
    await expect(page.getByRole("menu")).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("menu")).toBeHidden();
    await button(page, "Add exercise").click();
    await expect(page.getByRole("heading", { name: "Add exercises" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Add exercises" })).toBeHidden();
    await expect(button(page, "Log set 1")).toBeVisible();
  });
});

test.describe("plates and added weight", () => {
  test("plates on the bar add up to the weight", async ({ page }) => {
    await again(page, pastWorkout("old", 3, "Legs", [[SQUAT, [lift(20, 5), lift(20, 5)]]]));
    await button(page, "Plates").click();
    await button(page, "Add 25 kg to each side").click();
    await button(page, "Add 5 kg to each side").click();
    await button(page, "Done").click();
    await expect(weight(page)).toHaveValue("80");
    await expect(page.getByText("25 + 5 on each side")).toBeVisible();
  });

  test("the plates of one's own gym are remembered", async ({ page }) => {
    await again(page);
    await button(page, "Plates").click();
    await button(page, "Change plate sizes").click();
    const sizes = page.getByRole("dialog", { name: "Your plates" });
    await sizes.getByLabel("Another size (kg)").fill("0,75");
    await sizes.getByLabel("Another size (kg)").press("Enter");
    await expect(sizes.getByRole("button", { name: "0.75 kg" })).toHaveAttribute("aria-pressed", "true");
    await sizes.getByRole("button", { name: "15 kg" }).click();
    await expect(sizes.getByRole("button", { name: "15 kg" })).toHaveAttribute("aria-pressed", "false");

    // Back closes only the small sheet, and no set was logged by pressing Enter.
    await page.goBack();
    await expect(sizes).toBeHidden();
    await expect(button(page, "Add 0.75 kg to each side")).toBeVisible();
    await expect(button(page, "Add 15 kg to each side")).toHaveCount(0);
    await page.reload();
    await expect(button(page, "Add 0.75 kg to each side")).toBeVisible();
    await expect(button(page, "Add 15 kg to each side")).toHaveCount(0);
    await button(page, "Add 0.75 kg to each side").click();
    await button(page, "Done").click();
    await expect(weight(page)).toHaveValue("81.5");
    await expect(button(page, /^Set 1, .*, to do/)).toBeVisible();
  });

  test("counting plates replaces the weight, is offered next time, and reaches the server", async ({ page }) => {
    await again(page);
    await button(page, "Plates").click();
    await button(page, "Weight unknown").click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Plates", { exact: true }).last().fill("7");
    await expect(sheet.getByText("7 plates in total, 4 on one side and 3 on the other")).toBeVisible();
    await button(page, "Done").click();
    await expect(weight(page)).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Log", exact: true }).getByText("Plates in total", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Plates", { exact: true }).last()).toHaveValue("7");
    const pushed = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/sync" && response.request().method() === "POST" && response.request().postData()!.includes('"plates":7'));
    await log(page, "set 1");
    expect((await pushed).status()).toBe(200);
    await expect(button(page, /^Set 2, 7 plates × 5, to do/)).toBeVisible();
    await finish(page);
    await button(page, "Do it again").click();
    await expect(button(page, /^Set 1, 7 plates × 5, to do/)).toBeVisible();

    // And back again: a weight takes the place of the count.
    await button(page, "Plates").click();
    await button(page, "Work out the weight").click();
    await button(page, "Add 20 kg to each side").click();
    await button(page, "Done").click();
    await expect(weight(page)).toHaveValue("60");
  });

  test("a pull-up can have weight added, and keeps it next time", async ({ page }) => {
    await again(page, pastWorkout("old", 3, "Pull", [[PULL_UP, [lift(0, 8)].map((set): WorkoutSet => ({ ...set, weightG: null }))]]));
    await expect(page.getByLabel("Added weight (kg)")).toHaveCount(0);
    await button(page, "Add weight").click();
    await page.getByLabel("Added weight (kg)", { exact: true }).fill("10");
    await log(page, "set 1");
    await expect(button(page, /^Set 1, \+10 kg × 8, done/)).toBeVisible();
    await finish(page);
    await button(page, "Do it again").click();
    await expect(page.getByLabel("Added weight (kg)", { exact: true })).toHaveValue("10");
  });
});

test.describe("runs and holds", () => {
  test("reveals the top speed input above the Log button on a short screen", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 450 });
    await again(page, pastWorkout("old", 3, "Morning run", [[RUN, [run(5, 30)]]]));
    await button(page, "Top speed").click();
    const speed = page.getByLabel("Top speed", { exact: true });
    const logButton = button(page, "Log run");
    await expect(speed).toBeVisible();
    await expect(logButton).toBeVisible();
    const inputBox = (await speed.boundingBox())!;
    const buttonBox = (await logButton.boundingBox())!;
    expect(inputBox.y + inputBox.height).toBeLessThanOrEqual(buttonBox.y);
  });

  test("a quick run is logged with its time and top speed", async ({ page }) => {
    await again(page, pastWorkout("old", 3, "Morning run", [[RUN, [run(5, 30)]]]));
    await expect(page.getByText("6:00 /km · 10 km/h")).toBeVisible();
    await page.getByLabel("Minutes", { exact: true }).fill("27");
    await page.getByLabel("Seconds", { exact: true }).fill("75");
    await expect(page.getByText("5:39 /km · 10.6 km/h")).toBeVisible();
    await button(page, "Top speed").click();
    await page.getByLabel("Top speed", { exact: true }).fill("14.5");
    await log(page, "run");
    await expect(page.getByText("New record", { exact: true })).toBeVisible();
    // Nobody rests between sets of a run.
    await expect(page.getByRole("timer")).toHaveCount(0);
    await finish(page);
    await expect(page.getByText(/14\.5 km\/h/).first()).toBeVisible();
  });

  test("a treadmill run in three parts adds up", async ({ page }) => {
    await again(page, pastWorkout("old", 3, "Treadmill", [[TREADMILL, [run(5, 30)]]]));
    await button(page, "In parts, by speed").click();
    for (const [i, [speed, minutes]] of [["8", "5"], ["12", "2"], ["6", "3"]].entries()) {
      await page.getByLabel("Speed (km/h)", { exact: true }).fill(speed!);
      await page.getByLabel("Minutes", { exact: true }).fill(minutes!);
      await log(page, `part ${i + 1}`);
    }
    await button(page, "No more parts").click();
    await expect(page.getByText("1.37 km in 10:00 in total")).toBeVisible();
    await expect(page.getByText("All sets done")).toBeVisible();
    await expect(button(page, /^Part 2, 12 km\/h for 2:00, 0.4 km, done/)).toBeVisible();
    await finish(page);

    // Next time it offers the same parts.
    await button(page, "Do it again").click();
    await expect(button(page, /^Part 1, 8 km\/h for 5:00, 0.67 km, to do/)).toBeVisible();
  });

  test("a three-hour run is easy to enter", async ({ page }) => {
    await again(page, pastWorkout("old", 3, "Long run", [[RUN, [run(5, 30)]]]));
    await page.getByLabel("Distance (km)", { exact: true }).fill("30");
    await page.getByLabel("Hours", { exact: true }).fill("3");
    await page.getByLabel("Minutes", { exact: true }).fill("5");
    await log(page, "run");
    await expect(button(page, /^Run, 30 km in 3:05:00, done/)).toBeVisible();
  });

  test("a stopwatch times a plank, also while the page is away", async ({ page }) => {
    await again(page, pastWorkout("old", 3, "Core", [[PLANK, [{ ...lift(0, 0), weightG: null, reps: null, durationS: 60 }]]]));
    await button(page, "Start timer").click();
    await expect(button(page, "Stop and log set 1")).toBeVisible();
    await page.getByRole("link", { name: /^Back to Today/ }).click();
    await page.waitForTimeout(2_000);
    await page.getByRole("link", { name: /Resume/ }).first().click();
    await button(page, "Stop and log set 1").click();
    await expect(button(page, /^Set 1, 0:0[2-9], done/)).toBeVisible();
  });
});

test.describe("with the phone's keyboard open", () => {
  test.skip(({ isMobile }) => !isMobile, "Only a phone has a keyboard that takes half the screen");

  /** The button to log stays at the bottom of the panel, and could lie over the field. */
  const isOnTop = (field: Locator) =>
    field.evaluate((input) => {
      const { x, y, width, height } = input.getBoundingClientRect();
      return input.closest("label, [role=group], .MuiFormControl-root")!.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    });

  /** What a phone does when a number is tapped: the cursor goes there, and the keyboard takes its part of the screen. */
  async function typeOnPhone(page: Page, field: Locator, text: string, height = ABOVE_KEYBOARD.small): Promise<void> {
    const full = page.viewportSize()!;
    await field.tap();
    await expect(field).toBeFocused();
    await page.setViewportSize({ width: full.width, height });
    // On a small phone the header makes room for the fields, which shows that the page has noticed.
    if (height === ABOVE_KEYBOARD.small) await expect(page.getByRole("banner")).toHaveCount(0);
    await expect(field).toBeFocused();
    // A phone scrolls to the field by itself once the keyboard is there. A smaller window does not.
    await field.evaluate((input) => input.scrollIntoView({ block: "nearest" }));
    await expect.poll(() => isOnTop(field), "nothing covers the number").toBe(true);
    await page.keyboard.type(text);
    await expect(field).toHaveValue(text);
    await page.setViewportSize(full);
    await expect(field).toHaveValue(text);
  }

  for (const [place, exercise] of [["an outdoor", RUN], ["a treadmill", TREADMILL]] as const) {
    test(`every number of ${place} run can be typed`, async ({ page }) => {
      await again(page, pastWorkout("old", 3, "Run", [[exercise, [run(5, 30)]]]));
      await button(page, "Top speed").tap();
      await typeOnPhone(page, page.getByLabel("Top speed", { exact: true }), "13");
      await typeOnPhone(page, page.getByLabel("Top speed", { exact: true }), "14.5", ABOVE_KEYBOARD.large);
      await typeOnPhone(page, page.getByLabel("Distance (km)", { exact: true }), "6");
      await typeOnPhone(page, page.getByLabel("Hours", { exact: true }), "1");
      await typeOnPhone(page, page.getByLabel("Minutes", { exact: true }), "12");
      await typeOnPhone(page, page.getByLabel("Seconds", { exact: true }), "34");
      await log(page, "run");
      await expect(button(page, /^Run, 6 km in 1:12:34, top 14\.5 km\/h, done/)).toBeVisible();
    });
  }

  test("the weight, the reps and the numbers in the plates sheet can be typed", async ({ page }) => {
    await again(page);
    await typeOnPhone(page, weight(page), "82.5");
    await typeOnPhone(page, reps(page), "6");
    await button(page, "Plates").tap();
    await button(page, "Change plate sizes").tap();
    await typeOnPhone(page, page.getByLabel("Another size (kg)"), "7.5");
    await page.getByRole("dialog", { name: "Your plates" }).getByRole("button", { name: "Done" }).tap();
    await button(page, "Weight unknown").tap();
    await typeOnPhone(page, page.getByRole("dialog", { name: "Plates", exact: true }).getByLabel("Plates", { exact: true }), "7");
  });
});

test("only the number being typed stands out, without moving anything", async ({ page }) => {
  await again(page);
  const edgeOf = (label: string) =>
    page.getByLabel(label, { exact: true }).evaluate((input) => {
      const box = input.closest("label")!.parentElement!;
      const { outlineStyle, backgroundColor } = getComputedStyle(box);
      const { x, y, width, height } = box.getBoundingClientRect();
      return { isOn: outlineStyle === "solid", backgroundColor, place: [x, y, width, height].map(Math.round) };
    });
  const before = await edgeOf("Reps");
  await page.getByLabel("Reps", { exact: true }).click();
  const focused = await edgeOf("Reps");
  expect(focused.isOn).toBe(true);
  expect(focused.backgroundColor).not.toBe(before.backgroundColor);
  expect(focused.place).toEqual(before.place);
  expect((await edgeOf("Weight (kg)")).isOn).toBe(false);

  // Typing replaces the number, and an empty one still shows where typing goes.
  await page.keyboard.type("12");
  await expect(page.getByLabel("Reps", { exact: true })).toHaveValue("12");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(page.getByLabel("Reps", { exact: true })).toHaveValue("");
  expect((await edgeOf("Reps")).isOn).toBe(true);

  await weight(page).click();
  await page.keyboard.type("82.5");
  await expect(weight(page)).toHaveValue("82.5");
  expect([(await edgeOf("Weight (kg)")).isOn, (await edgeOf("Reps")).isOn]).toEqual([true, false]);

  await weight(page).blur();
  await button(page, /^Raise weight/).click();
  await expect(weight(page)).toHaveValue("85");
  expect((await edgeOf("Weight (kg)")).isOn).toBe(false);
});

test.describe("rest", () => {
  test("keeps added time over a trip to Today, and stays away once skipped", async ({ page }) => {
    await again(page);
    await log(page, "set 1");
    await expect(page.getByRole("timer")).toBeVisible();
    await button(page, "+30 s").click();
    await button(page, "+30 s").click();
    await expect(page.getByRole("timer")).toContainText(/2:[0-3]\d/);
    await page.getByRole("link", { name: /^Back to Today/ }).click();
    await page.getByRole("link", { name: /Resume/ }).first().click();
    await expect(page.getByRole("timer")).toContainText(/2:[0-3]\d/);
    await button(page, "Skip").click();
    await expect(page.getByRole("timer")).toHaveCount(0);
    await page.getByRole("link", { name: /^Back to Today/ }).click();
    await page.getByRole("link", { name: /Resume/ }).first().click();
    await expect(button(page, "Log set 2")).toBeVisible();
    await expect(page.getByRole("timer")).toHaveCount(0);
  });

  test("the next exercise, its set and its last numbers can be read while resting", async ({ page, isMobile }) => {
    test.skip(!isMobile, "On a wide screen the rest takes the place of the title");
    await again(page, pastWorkout("old", 3, "Push", [[SQUAT, [lift(80, 5)]], [LATERAL_RAISE, [lift(10, 12)]]]));
    await log(page, "set 1");
    await expect(page.getByRole("timer")).toBeVisible();
    const panel = page.getByRole("region", { name: "Log", exact: true });
    await expect(panel.getByRole("heading", { name: "Lateral Raise" })).toBeVisible();
    await expect(panel.getByText("Set 1 of 1")).toBeVisible();
    await expect(panel.getByText(/^Last time: 10 kg × 12/)).toBeVisible();
  });
});

test.describe("the layout", () => {
  const FOUR = pastWorkout("old", 3, "Push", [
    [SQUAT, [lift(80, 5), lift(80, 5), lift(80, 5), lift(80, 5), lift(80, 5)]],
    [LATERAL_RAISE, [lift(10, 12)]],
    [PULL_UP, [{ ...lift(0, 8), weightG: null }]],
    [RUN, [run(5, 30)]],
  ]);

  test("on a small phone the current set, the fields and the button are always in view", async ({ page }) => {
    await page.setViewportSize(SMALL_PHONE);
    await again(page, FOUR);
    for (const set of ["set 1", "set 2", "set 3", "set 4"]) {
      await log(page, set);
      await expect(page.locator("[aria-current='true']")).toBeInViewport({ ratio: 1 });
      await expect(weight(page)).toBeInViewport({ ratio: 1 });
      await expect(button(page, /^Log set/)).toBeInViewport({ ratio: 1 });
    }
    const clipped = await page.locator("main section").evaluateAll((cards) => cards.filter((card) => card.scrollHeight > card.clientHeight + 1 && getComputedStyle(card).overflowY === "hidden").length);
    expect(clipped).toBe(0);
  });

  test("the button to log does not move when the rest or a record comes and goes", async ({ page }) => {
    await page.setViewportSize(SMALL_PHONE);
    await again(page, FOUR);
    const top = async () => Math.round((await button(page, /^Log set/).boundingBox())!.y);
    const before = await top();
    await button(page, /^Raise weight/).click();
    await log(page, "set 1");
    await expect(page.getByText("New record", { exact: true })).toBeVisible();
    expect(await top()).toBe(before);
    await expect(page.getByRole("timer")).toBeVisible();
    expect(await top()).toBe(before);
    await button(page, "Skip").click();
    expect(await top()).toBe(before);
  });
});

test("an unplanned workout is named after its first exercise, and a routine can take over what was added", async ({ page }) => {
  await member(page, [routineRecord("legs", "Legs", [[SQUAT, 1]]), pastWorkout("old", 3, "Other", [[SQUAT, [lift(80, 5)]]])]);
  await page.goto("/");
  await button(page, "Start Legs").first().click();
  await log(page, "set 1");
  await button(page, "One more set of Barbell Squat").click();
  await log(page, "set 2");
  await button(page, "Finish workout").click();
  await page.getByRole("checkbox", { name: /Also add to the routine Legs/ }).check();
  await button(page, "Save workout").click();
  await expect(page).toHaveURL(/\/history\/.+/);
  await page.goto("/routines/legs");
  await expect(page.getByText(/2/).first()).toBeVisible();
});

test("an empty workout is offered the name of the first exercise that was done", async ({ page }) => {
  await member(page, [LEGS]);
  await page.goto("/");
  await button(page, "Start an empty workout").click();
  await button(page, "Add exercise").click();
  await page.getByRole("searchbox").fill("barbell squat");
  await button(page, /^Barbell Squat/).first().click();
  await button(page, /^Add 1/).click();
  await log(page, "set 1");
  await button(page, "Finish").click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Barbell Squat");
});

test("an exercise can be replaced when the machine is taken", async ({ page }) => {
  await again(page);
  await log(page, "set 1");
  await pressMenuItem(page, "Barbell Squat", "Replace exercise");
  await expect(page.getByRole("heading", { name: "Replace exercise" })).toBeVisible();
  await page.getByRole("searchbox").fill("leg press");
  await button(page, /^Leg Press/).first().click();
  await expect(page.getByRole("heading", { name: "Leg Press" }).first()).toBeVisible();
  await expect(button(page, /^Barbell Squat/)).toBeVisible();
  await expect(page.getByText("Not done yet")).toHaveCount(2);
});

test("a keyboard is enough", async ({ page, isMobile }) => {
  test.skip(isMobile, "Phones move to the next field instead");
  await again(page);
  await expect(weight(page)).toBeFocused();
  await page.keyboard.type("85");
  await page.keyboard.press("Enter");
  await expect(button(page, "Log set 2")).toBeVisible();
  await expect(weight(page)).toBeFocused();
  await expect(weight(page)).toHaveValue("85");
  await page.keyboard.press("ArrowUp");
  await expect(weight(page)).toHaveValue("87.5");
});

test("no phone keyboard opens after a tap", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Only matters where a keyboard covers the screen");
  await again(page);
  await weight(page).tap();
  await weight(page).fill("85");
  await button(page, "Log set 1").tap();
  await expect(button(page, "Log set 2")).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("INPUT");
});

test("removed things can be brought back from the history", async ({ page }) => {
  await member(page, [LEGS]);
  await page.goto("/history/old");
  await button(page, "Delete").click();
  await expect(page.getByText("No workouts yet").first()).toBeVisible();
  await button(page, "Undo").click();
  await expect(page.getByText("Legs").first()).toBeVisible();
});

test("a routine added to an empty workout makes it that routine, and later only adds what is missing", async ({ page }) => {
  const days = Array.from({ length: 7 }, () => ["legs"]);
  await member(page, [
    routineRecord("legs", "Legs", [[SQUAT, 2]]),
    routineRecord("mix", "Mix", [[SQUAT, 1], [PLANK, 1]], 1),
    { id: "plan", kind: "plan", deleted: false, updatedAt: 1, data: { days } },
    pastWorkout("old", 9, "Other", [[SQUAT, [lift(80, 5)]]]),
  ]);
  await page.goto("/");
  await button(page, "Start an empty workout").click();
  await expect(button(page, "Add exercise")).toBeVisible();
  await button(page, "Add routine").click();
  const picker = page.getByRole("dialog", { name: "Add routine" });
  await picker.getByRole("button", { name: /^Legs/ }).click();
  await expect(picker).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Legs" })).toBeVisible();
  await expect(weight(page)).toHaveValue("80");

  await button(page, "Add routine").click();
  await picker.getByRole("button", { name: /^Mix/ }).click();
  await expect(page.getByText("Mix added. Barbell Squat was already here.")).toBeVisible();
  await expect(button(page, "Options for Plank")).toHaveCount(1);
  await expect(button(page, "Options for Barbell Squat")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "Legs" })).toBeVisible();

  await log(page, "set 1");
  await finish(page);
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Done for today" })).toBeVisible();
});

test("a run says where it is, can be switched until a part is logged, and starts there the next time", async ({ page }) => {
  await member(page, [pastWorkout("old", 9, "Run", [[RUN, [run(5, 30)]]])]);
  await page.goto("/");
  await button(page, "Log a run").click();
  const place = page.getByRole("group", { name: "Where you run" });
  await expect(place.getByRole("button", { name: "Outdoor" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { level: 1, name: "Run" })).toBeVisible();
  await place.getByRole("button", { name: "Treadmill" }).click();
  await expect(place.getByRole("button", { name: "Treadmill" })).toHaveAttribute("aria-pressed", "true");
  // Never done there, so the numbers stay.
  await expect(page.getByLabel(/^Distance/)).toHaveValue("5");
  await log(page, "run");
  await expect(place).toHaveCount(0);
  await finish(page);
  await expect(page.getByText("Run (Treadmill)").filter({ visible: true }).first()).toBeVisible();
  await page.goto("/");
  await button(page, "Log a run").click();
  await expect(place.getByRole("button", { name: "Treadmill" })).toHaveAttribute("aria-pressed", "true");
});
