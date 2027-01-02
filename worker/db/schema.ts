import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const now = sql`(unixepoch() * 1000)`;

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    /** Lower-cased and trimmed before it gets here. */
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    /** Null until the emailed link is used. An unverified account cannot sign in. */
    emailVerifiedAt: integer("email_verified_at"),
    createdAt: integer("created_at").notNull().default(now),
    /** The highest `records.rev` handed out to this user; devices sync from it. */
    rev: integer("rev").notNull().default(0),
    recordCount: integer("record_count").notNull().default(0),
    recordBytes: integer("record_bytes").notNull().default(0),
  },
  (t) => [uniqueIndex("idx_users_email").on(t.email)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    /** SHA-256 of the cookie token; the raw token is never stored. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [index("idx_sessions_user_id").on(t.userId), index("idx_sessions_expires_at").on(t.expiresAt)],
);

/** Single-use email links. The raw token exists only in the email. */
export const emailTokens = sqliteTable(
  "email_tokens",
  {
    /** SHA-256 of the raw token. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose", { enum: ["verify", "reset"] }).notNull(),
    expiresAt: integer("expires_at").notNull(),
    usedAt: integer("used_at"),
    createdAt: integer("created_at").notNull().default(now),
    passwordHash: text("password_hash"),
  },
  (t) => [
    index("idx_email_tokens_user_id_purpose_created_at").on(t.userId, t.purpose, t.createdAt),
    index("idx_email_tokens_expires_at").on(t.expiresAt),
  ],
);

/**
 * Everything a person logs, one row per workout, routine, custom exercise or settings. `data` is JSON validated by
 * shared/schemas.ts. The phone works on whole records offline, so storing them whole keeps sync to one upsert.
 */
export const records = sqliteTable(
  "records",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Made on the device, so a retry after a lost response updates the same row instead of adding another. */
    id: text("id").notNull(),
    kind: text("kind").notNull(),
    data: text("data").notNull(),
    /** Deleted rows stay as markers so other devices learn about the deletion. */
    deleted: integer("deleted", { mode: "boolean" }).notNull().default(false),
    /** When the device made the change; the newest change wins. */
    updatedAt: integer("updated_at").notNull(),
    rev: integer("rev").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] }), index("idx_records_user_id_rev").on(t.userId, t.rev)],
);

/** Exact counts for the limits in lib/limits.ts, one row for each thing that is counted. */
export const counters = sqliteTable(
  "counters",
  {
    key: text("key").primaryKey(),
    used: integer("used").notNull(),
    /** From this moment on the count starts again. */
    resetsAt: integer("resets_at").notNull(),
  },
  (t) => [index("idx_counters_resets_at").on(t.resetsAt)],
);
