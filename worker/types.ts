import type { users } from "./db/schema";

export type UserRow = typeof users.$inferSelect;

export interface AppEnv {
  Bindings: Env;
  Variables: { user: UserRow };
}
