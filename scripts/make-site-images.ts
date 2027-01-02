// Takes the pictures of the app on the welcome page, and draws the one for shared links. Everything in them is made up.
// Run again after a redesign: start `node scripts/e2e-server.ts` with E2E_PORT, then run this with the same E2E_PORT.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";
import { E2E_ORIGIN } from "../e2e/env.ts";
import { lift, member, pastWorkout, randomIp, routineRecord, workoutAt } from "../e2e/helpers.ts";
import type { SyncRecord } from "../shared/schemas.ts";
import { fromRoot } from "./root.ts";

const DAY_MS = 86_400_000;
const SIZE = { width: 390, height: 844 };
const BENCH = "Barbell_Bench_Press_-_Medium_Grip";
const PUSH: [id: string, kg: number][] = [[BENCH, 70], ["Dumbbell_Shoulder_Press", 18], ["Incline_Dumbbell_Press", 24], ["Side_Lateral_Raise", 10], ["Triceps_Pushdown", 32]];

/** The next time it is this day of the week (Monday is 1), at six in the evening. */
function next(weekday: number): Date {
  const day = new Date();
  day.setDate(day.getDate() + ((weekday + 7 - day.getDay()) % 7));
  day.setHours(18, 0, 0, 0);
  return day;
}
const daysBefore = (day: Date, n: number) => new Date(day.getTime() - n * DAY_MS);
const plan: SyncRecord = { id: "plan", kind: "plan", deleted: false, updatedAt: Date.now() - 30 * DAY_MS, data: { days: [["push"], [], ["pull"], [], ["legs"], [], []] } };
const routines = [
  routineRecord("push", "Push", PUSH.map(([id]) => [id, 3])),
  routineRecord("pull", "Pull", [["Wide-Grip_Lat_Pulldown", 3], ["Seated_Cable_Rows", 3], ["Face_Pull", 3], ["Dumbbell_Bicep_Curl", 3]], 1),
  routineRecord("legs", "Legs", [["Barbell_Squat", 3], ["Romanian_Deadlift", 3], ["Leg_Press", 3], ["Standing_Calf_Raises", 3]], 2),
];
const pushOn = (id: string, at: Date) => workoutAt(id, at, "Push", PUSH.map(([exercise, kg]) => [exercise, [lift(kg, 8), lift(kg, 8), lift(kg, 6)]]), "push");

const monday = next(1);
const wednesday = next(3);
/** Nine months of a slow, uneven rise, as it goes. */
const rise = Array.from({ length: 40 }, (_, i) => 55 + Math.round((i * 0.66 + [0, -2.5, 1.5, 2.5][i % 4]!) / 2.5) * 2.5);
const SHOTS: { name: string; now: Date; records: SyncRecord[]; open(page: Page): Promise<unknown> }[] = [
  {
    name: "workout",
    now: monday,
    records: [...routines, plan, pushOn("last", daysBefore(monday, 7))],
    async open(page) {
      await page.goto("/");
      await page.getByRole("button", { name: "Start Push" }).click();
      await page.getByRole("button", { name: "Log set 1" }).click();
      await page.clock.fastForward(30_000);
      await page.getByRole("button", { name: "Log set 2" }).waitFor();
    },
  },
  { name: "today", now: monday, records: [...routines, plan, pushOn("last", daysBefore(monday, 7))], open: (page) => page.goto("/") },
  { name: "week", now: wednesday, records: [...routines, plan, pushOn("done", daysBefore(wednesday, 2))], open: (page) => page.goto("/week") },
  {
    name: "progress",
    now: new Date(),
    records: rise.map((kg, i) => pastWorkout(`w${i}`, (rise.length - 1 - i) * 7 + 2, "Push", [[BENCH, [lift(kg, 6), lift(kg, 6)]]])),
    open: (page) => page.goto(`/progress/${BENCH}`),
  },
];

const browser = await chromium.launch();
/** Playwright only writes PNG and JPEG, so the browser itself turns the picture into the smaller WebP. */
async function toWebp(page: Page, png: Buffer): Promise<Buffer> {
  const url = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.82);
  }, png.toString("base64"));
  return Buffer.from(url.split(",")[1]!, "base64");
}
for (const { name, now, records, open } of SHOTS) {
  for (const colorScheme of ["light", "dark"] as const) {
    const context = await browser.newContext({ baseURL: E2E_ORIGIN, viewport: SIZE, deviceScaleFactor: 2, colorScheme, hasTouch: true, isMobile: true, locale: "en-IN", timezoneId: "Asia/Kolkata", extraHTTPHeaders: { "cf-connecting-ip": randomIp() } });
    const page = await context.newPage();
    await page.clock.install({ time: now });
    await member(page, records);
    await open(page);
    await page.locator("h1").first().waitFor();
    await page.waitForTimeout(900);
    const png = await page.screenshot();
    const blank = await context.newPage();
    writeFileSync(fromRoot(`src/site/shots/${name}-${colorScheme}.webp`), await toWebp(blank, png));
    await context.close();
  }
}

const dataUrl = (path: string, type: string) => `data:${type};base64,${readFileSync(fromRoot(path)).toString("base64")}`;
const share = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await share.setContent(`<style>
  * { margin: 0; box-sizing: border-box; }
  body { position: relative; width: 1200px; height: 630px; overflow: hidden; color: #fff; font: 32px/1.35 Roboto, "Segoe UI", sans-serif;
    background: linear-gradient(90deg, rgb(4 17 12 / .92) 35%, rgb(4 17 12 / .45)), url(${dataUrl("public/training.webp", "image/webp")}) 50% 53% / cover; }
  div { position: absolute; left: 72px; top: 96px; width: 620px; }
  b { display: flex; align-items: center; gap: 20px; font-size: 56px; letter-spacing: -.045em; } b img { width: 76px; }
  h1 { margin: 52px 0 24px; font-size: 68px; line-height: 1.05; letter-spacing: -.04em; } p { color: #e2eee8; }
  .phone { position: absolute; right: 84px; top: 64px; width: 330px; border: 9px solid #1b2624; border-radius: 42px; }
</style><div><b><img src="${dataUrl("public/icon.svg", "image/svg+xml")}">Fit</b><h1>The workout log that remembers your last set</h1><p>Weights and running. Free, no ads.</p></div><img class="phone" src="${dataUrl("src/site/shots/workout-light.webp", "image/webp")}">`);
await share.waitForTimeout(300);
writeFileSync(fromRoot("src/site/share.jpg"), await share.screenshot({ type: "jpeg", quality: 84 }));
await browser.close();
console.log("Pictures written");
