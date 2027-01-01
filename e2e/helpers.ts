import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import type { SyncRecord, WorkoutSet } from "../shared/schemas.ts";
import { E2E_LOG, E2E_ORIGIN } from "./env.ts";

export const PASSWORD = "correct horse battery";

let counter = 0;
export const newEmail = () => `e2e-${Date.now()}-${process.pid}-${counter++}@example.com`;

/** Every test gets an address of its own, so the per-IP limits never make tests affect each other. */
export const randomIp = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join(".")}`;

/** The newest emailed link, read from the server's output like a person would read it from their inbox. */
export async function emailedLink(email: string, path: "verify" | "reset"): Promise<string> {
  let link: string | undefined;
  await expect(() => {
    const line = readFileSync(E2E_LOG, "utf8")
      .split("\n")
      .findLast((l) => l.includes(`to=${email} `) && l.includes(`/${path}#`));
    link = line && /link=(\S+)/.exec(line)?.[1];
    expect(link).toBeTruthy();
  }).toPass({ timeout: 10_000 });
  return link!;
}

async function post(page: Page, path: string, data: unknown): Promise<void> {
  const res = await page.request.post(`/api${path}`, { data, headers: { origin: E2E_ORIGIN } });
  expect(res.ok(), `${path}: ${res.status()} ${await res.text()}`).toBe(true);
}

/** Someone who signed up but has not opened the link in the email yet. */
export async function newcomer(page: Page): Promise<string> {
  const email = newEmail();
  await post(page, "/auth/signup", { email, password: PASSWORD });
  return email;
}

/** Safari reports a request that is cut off by leaving the page as an error, so let the last one finish first. */
export const settled = (page: Page) => page.waitForLoadState("networkidle");

/** Signs this page in as a new, confirmed person, optionally with data already in the account. */
export async function member(page: Page, records: SyncRecord[] = []): Promise<string> {
  const email = newEmail();
  await post(page, "/auth/signup", { email, password: PASSWORD });
  await post(page, "/auth/verify", { token: (await emailedLink(email, "verify")).split("#")[1] });
  await post(page, "/auth/login", { email, password: PASSWORD });
  for (let i = 0; i < records.length; i += 50) await post(page, "/sync", { records: records.slice(i, i + 50) });
  return email;
}

export const routineRecord = (id: string, name: string, exercises: [exerciseId: string, sets: number][], sort = 0): SyncRecord => ({
  id,
  kind: "routine",
  deleted: false,
  updatedAt: Date.now(),
  data: { name, sort, items: exercises.map(([exerciseId, sets], i) => ({ id: `${id}-${i}`, exerciseId, sets })) },
});

const DAY_MS = 86_400_000;
const empty: WorkoutSet = { weightG: null, plates: null, reps: null, durationS: null, distanceM: null, topSpeedMPerH: null, doneAt: 1 };
export const lift = (kg: number, reps: number): WorkoutSet => ({ ...empty, weightG: kg * 1_000, reps });
export const run = (km: number, minutes: number): WorkoutSet => ({ ...empty, distanceM: km * 1_000, durationS: Math.round(minutes * 60) });

/** A run with the fastest speed it reached, in km/h. */
export const fastRun = (km: number, minutes: number, topKmh: number): WorkoutSet => ({ ...run(km, minutes), topSpeedMPerH: topKmh * 1_000 });

const NOON = 12;
/** Noon on a day of this month (0), the one before (1) and so on. Whole months in the past come out the same on every day of the year. */
export const dayOf = (monthsAgo: number, day: number): Date => new Date(new Date().getFullYear(), new Date().getMonth() - monthsAgo, day, NOON);

export const pastWorkout = (id: string, daysAgo: number, name: string, exercises: [exerciseId: string, sets: WorkoutSet[]][], routineId: string | null = null): SyncRecord =>
  workoutAt(id, new Date(Date.now() - daysAgo * DAY_MS), name, exercises, routineId);

export function workoutAt(id: string, start: Date, name: string, exercises: [exerciseId: string, sets: WorkoutSet[]][], routineId: string | null = null): SyncRecord {
  const startedAt = start.getTime();
  return {
    id,
    kind: "workout",
    deleted: false,
    updatedAt: startedAt,
    data: {
      name,
      startedAt,
      finishedAt: startedAt + 52 * 60_000,
      routineId,
      notes: "",
      entries: exercises.map(([exerciseId, sets], i) => ({ id: `${id}-${i}`, exerciseId, sets })),
    },
  };
}
