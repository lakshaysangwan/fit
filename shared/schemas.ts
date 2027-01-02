import { z } from "zod";
import { planSchema, weekOverrideSchema, type Plan, type WeekOverride } from "./plan";

/* ---------- Accounts ---------- */

export const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email").max(254));
const newPassword = z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`).max(PASSWORD_MAX);
const anyPassword = z.string().min(1, "Enter your password").max(PASSWORD_MAX);
const BAD_LINK = "This link has expired or was already used.";
const linkToken = z.string(BAD_LINK).min(20, BAD_LINK).max(100, BAD_LINK);

export const signupSchema = z.object({ email, password: newPassword, code: z.string().trim().max(100).default("") });
export const loginSchema = z.object({ email, password: anyPassword });
export const emailSchema = z.object({ email });
export const resendSchema = emailSchema.extend({ password: newPassword.optional() });
export const verifySchema = z.object({ token: linkToken });
export const resetSchema = z.object({ token: linkToken, password: newPassword });
export const deleteAccountSchema = z.object({ password: anyPassword });

export interface User {
  id: string;
  email: string;
}

export const ERROR_CODES = [
  "validation",
  "unauthenticated",
  "email_unverified",
  "email_taken",
  "account_changed",
  "storage_limit",
  "forbidden",
  "not_found",
  "too_large",
  "rate_limited",
  "unavailable",
  "internal",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiErrorBody {
  error: string;
  code: ErrorCode;
  fields?: Record<string, string>;
}

/* ---------- Training data (one JSON document per record) ---------- */

/** What gets measured for an exercise, and so which inputs the log panel shows. */
export const METRICS = ["weight_reps", "reps", "duration", "distance_duration"] as const;
export type Metric = (typeof METRICS)[number];

/** One tonne: far past any lift, and a guard against typing slips. */
export const MAX_WEIGHT_G = 1_000_000;

/** 200 km/h, as a guard against typing slips. */
export const MAX_SPEED_M_PER_H = 200_000;

/** Weights are whole grams and distances whole metres, so switching units never loses precision. */
export const setSchema = z
  .object({
    /** The weight lifted. For an exercise counted in reps, such as pull-ups, the weight added to the body. */
    weightG: z.int().min(0).max(MAX_WEIGHT_G).nullable(),
    /** How many plates were used when their weight is unknown. A set has a weight or a plate count, never both. */
    plates: z.int().min(0).max(100).nullable(),
    reps: z.int().min(0).max(1_000).nullable(),
    durationS: z.int().min(0).max(172_800).nullable(),
    distanceM: z.int().min(0).max(1_000_000).nullable(),
    /** The fastest speed reached, as read from a treadmill or watch. Distance and time alone only give the average. */
    topSpeedMPerH: z.int().min(0).max(MAX_SPEED_M_PER_H).nullable(),
    /** When the set was logged; null while it is still planned. */
    doneAt: z.int().min(0).nullable(),
  })
  .refine((set) => set.weightG === null || set.plates === null, "Use a weight or a plate count, not both");
export type WorkoutSet = z.infer<typeof setSchema>;

const recordId = z.string().min(1).max(80);
const entrySchema = z.object({
  id: recordId,
  exerciseId: recordId,
  sets: z.array(setSchema).max(50),
  /** Left out on purpose in the workout in progress, so the app stops coming back to it. */
  skipped: z.boolean().optional(),
});
export type WorkoutEntry = z.infer<typeof entrySchema>;

export const workoutSchema = z.object({
  name: z.string().max(80),
  startedAt: z.int().min(0),
  /** Null while the workout is in progress. */
  finishedAt: z.int().min(0).nullable(),
  routineId: recordId.nullable(),
  notes: z.string().max(2_000),
  entries: z.array(entrySchema).max(40),
});
export type Workout = z.infer<typeof workoutSchema>;

export const routineSchema = z.object({
  name: z.string().min(1).max(80),
  sort: z.int().min(0),
  items: z.array(z.object({ id: recordId, exerciseId: recordId, sets: z.int().min(1).max(20) })).max(40),
});
export type Routine = z.infer<typeof routineSchema>;

export const exerciseSchema = z.object({
  name: z.string().trim().min(1, "Give it a name").max(80),
  metric: z.enum(METRICS),
  muscle: z.string().max(40),
  equipment: z.string().max(40),
});
export type Exercise = z.infer<typeof exerciseSchema>;

/** Plates of one gym, in the unit they are labelled with. */
export const MAX_PLATE_SIZE = 100;
const plateSizes = z.array(z.number().positive().max(MAX_PLATE_SIZE)).max(20);

export const settingsSchema = z.object({
  weightUnit: z.enum(["kg", "lb"]),
  distanceUnit: z.enum(["km", "mi"]),
  /** Rest countdown in seconds; 0 turns it off. */
  restS: z.int().min(0).max(900),
  /** The plates this person can load. Left out until they change the usual ones. */
  plates: z.object({ kg: plateSizes, lb: plateSizes }).partial().optional(),
});
export type Settings = z.infer<typeof settingsSchema>;
/** Settings are one record per person, so they have a fixed id. */
export const SETTINGS_ID = "settings";

/* ---------- Sync ---------- */

/** "plan" is the week that repeats, "week" is one week that differs from it. */
export const RECORD_KINDS = ["workout", "routine", "exercise", "settings", "plan", "week"] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

export interface RecordData {
  workout: Workout;
  routine: Routine;
  exercise: Exercise;
  settings: Settings;
  plan: Plan;
  week: WeekOverride;
}

const common = { id: recordId, updatedAt: z.int().min(0) };
const live = <K extends RecordKind, S extends z.ZodType>(kind: K, data: S) =>
  z.object({ ...common, kind: z.literal(kind), deleted: z.literal(false), data });

/** A record that is not deleted, with its data. Also what a backup file holds. */
export const liveRecordSchema = z.discriminatedUnion("kind", [
  live("workout", workoutSchema),
  live("routine", routineSchema),
  live("exercise", exerciseSchema),
  live("settings", settingsSchema),
  live("plan", planSchema),
  live("week", weekOverrideSchema),
]);
const deletedRecord = z.object({ ...common, kind: z.enum(RECORD_KINDS), deleted: z.literal(true), data: z.null() });

export const syncRecordSchema = z.union([liveRecordSchema, deletedRecord]);
export type SyncRecord = z.infer<typeof syncRecordSchema>;

export const PUSH_MAX_RECORDS = 50;
export const pushSchema = z.object({ records: z.array(syncRecordSchema).min(1).max(PUSH_MAX_RECORDS) });
export const pullSchema = z.object({ since: z.coerce.number().int().min(0).default(0) });

export interface PullResult {
  records: SyncRecord[];
  /** Pass back as `since` next time. */
  cursor: number;
  hasMore: boolean;
}
