import { z } from "zod";

export const DAYS_IN_WEEK = 7;
/** Room for a run and weights on the same day, without a day turning into an endless list. */
export const MAX_SESSIONS_PER_DAY = 4;

const routineId = z.string().min(1).max(80);

/** The routines for each weekday, Monday first. An empty day is a rest day. The same plan repeats every week. */
export const planSchema = z.object({ days: z.array(z.array(routineId).max(MAX_SESSIONS_PER_DAY)).length(DAYS_IN_WEEK) });
export type Plan = z.infer<typeof planSchema>;
/** The plan is one record per person, so it has a fixed id. */
export const PLAN_ID = "plan";

/** One week that differs from the plan. It replaces the plan for that week only. */
export const weekOverrideSchema = planSchema;
export type WeekOverride = z.infer<typeof weekOverrideSchema>;

/** The id of a week's own record, from the local date of its Monday: "week-2026-12-28". */
export function weekOverrideId(monday: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `week-${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`;
}
