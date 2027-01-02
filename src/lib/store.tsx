import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PLAN_ID, type Plan, type WeekOverride } from "@shared/plan";
import { SETTINGS_ID, type Exercise, type RecordData, type RecordKind, type Routine, type Settings, type User, type Workout } from "@shared/schemas";
import library from "@/data/exercise-library.json";
import { api } from "./api";
import { FitDb } from "./db";
import { isGuest } from "./guest";
import { useSession } from "./session";
import { syncOnce, type SyncResult } from "./sync";
import { newestFirst, type Saved } from "./training";
import { unitsForLocale } from "./units";

const LIBRARY = library as Saved<Exercise>[];
const DEFAULT_REST_S = 90;
/** Waits for a pause in tapping, so a burst of changes becomes one request. */
const SYNC_DELAY_MS = 1_500;
const RETRY_MS = 60_000;
const UNKNOWN_EXERCISE: Exercise = { name: "Unknown exercise", metric: "weight_reps", muscle: "", equipment: "" };

const defaultSettings = (): Settings => ({ ...unitsForLocale(navigator.language), restS: DEFAULT_REST_S });

/** "local" is for a guest: there is no account to send anything to. */
export type SyncStatus = SyncResult | "syncing" | "local";

interface Store {
  user: User;
  db: FitDb;
  settings: Settings;
  /** The workout in progress, if any. */
  active: Saved<Workout> | null;
  /** Finished workouts, newest first. */
  finished: Saved<Workout>[];
  routines: Saved<Routine>[];
  /** The week that repeats. Null until one is made. */
  plan: Plan | null;
  /** Single weeks that differ from the plan. `readWeek` picks the right one. */
  overrides: Saved<WeekOverride>[];
  /** The person's own exercises first, then the library. */
  exercises: Saved<Exercise>[];
  isCustom(id: string): boolean;
  exerciseOf(id: string): Exercise;
  /** Changes a record on this device at once; it reaches the server when it can. Return null to delete. */
  change<K extends RecordKind>(kind: K, id: string, change: (current: RecordData[K] | null) => RecordData[K] | null): Promise<void>;
  sync: { status: SyncStatus; unsynced: number; now(): void };
}

const StoreContext = createContext<Store | null>(null);

/** Syncs soon after a change, when the connection or the app comes back, and every minute while changes wait. */
function useSync(db: FitDb, isLocal: boolean) {
  const { sessionEnded } = useSession();
  const [status, setStatus] = useState<SyncStatus>(isLocal ? "local" : "syncing");
  const running = useRef(false);
  const again = useRef(false);
  const retryRequested = useRef(false);
  const timer = useRef<number>(undefined);

  const run = useCallback(async (retryBlocked = false) => {
    if (isLocal) return;
    retryRequested.current ||= retryBlocked;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    setStatus("syncing");
    let result: SyncResult;
    do {
      again.current = false;
      const retry = retryRequested.current;
      retryRequested.current = false;
      result = await syncOnce(db, api, undefined, retry);
    } while (again.current && result !== "signed_out" && result !== "account_changed");
    running.current = false;
    if (result === "signed_out" || result === "account_changed") sessionEnded(db.userId, result === "account_changed");
    else setStatus(result);
  }, [db, isLocal, sessionEnded]);

  const soon = useCallback(
    (delay = SYNC_DELAY_MS) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void run(), delay);
    },
    [run],
  );

  useEffect(() => {
    if (isLocal) return;
    soon(0);
    const onVisible = () => void (document.visibilityState === "visible" && run());
    const onOnline = () => void run();
    const retry = window.setInterval(() => void db.hasPendingUpload().then((pending) => (pending ? run() : undefined)), RETRY_MS);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(retry);
      window.clearTimeout(timer.current);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [db, isLocal, run, soon]);

  return { status, run, soon };
}

interface ProviderProps {
  user: User;
  /** Shown for the moment it takes to open what is stored on this device. */
  fallback: ReactNode;
  /** Shown instead of the app until this device has downloaded the account once. */
  firstDownload(state: { failed: boolean; onRetry(): void }): ReactNode;
  children: ReactNode;
}

/**
 * Opens this person's data. The screens wait for the first download, so they never mistake an account that has not
 * arrived yet for an empty one. After that they open at once, with or without a connection.
 */
export function StoreProvider({ user, fallback, firstDownload, children }: ProviderProps) {
  const db = useMemo(() => new FitDb(user.id), [user.id]);
  useEffect(() => () => db.close(), [db]);
  const isLocal = isGuest(user);
  const sync = useSync(db, isLocal);
  const hasPulled = useLiveQuery(() => db.hasPulled(), [db]);

  if (hasPulled === undefined) return fallback;
  if (!hasPulled && !isLocal) return firstDownload({ failed: sync.status === "offline" || sync.status === "failed", onRetry: () => void sync.run() });
  return (
    <LoadedStore user={user} db={db} sync={sync} fallback={fallback}>
      {children}
    </LoadedStore>
  );
}

type LoadedProps = Pick<ProviderProps, "user" | "fallback" | "children"> & { db: FitDb; sync: ReturnType<typeof useSync> };

function LoadedStore({ user, db, sync: { status, run, soon }, fallback, children }: LoadedProps) {
  const workouts = useLiveQuery(() => db.live("workout"), [db]);
  const routines = useLiveQuery(() => db.live("routine"), [db]);
  const custom = useLiveQuery(() => db.live("exercise"), [db]);
  const settings = useLiveQuery(() => db.live("settings"), [db]);
  const plans = useLiveQuery(() => db.live("plan"), [db]);
  const overrides = useLiveQuery(() => db.live("week"), [db]);
  const unsynced = useLiveQuery(() => db.unsyncedCount(), [db]) ?? 0;

  const change = useCallback<Store["change"]>(
    async (kind, id, update) => {
      await db.change(kind, id, update);
      soon();
    },
    [db, soon],
  );

  const catalog = useMemo(() => {
    const exercises = [...(custom ?? []).toSorted((a, b) => a.name.localeCompare(b.name)), ...LIBRARY];
    const byId = new Map(exercises.map((e) => [e.id, e]));
    const customIds = new Set(custom?.map((e) => e.id));
    return { exercises, exerciseOf: (id: string) => byId.get(id) ?? UNKNOWN_EXERCISE, isCustom: (id: string) => customIds.has(id) };
  }, [custom]);

  const store = useMemo<Store | null>(() => {
    if (!workouts || !routines || !custom || !settings || !plans || !overrides) return null;
    const sorted = workouts.toSorted(newestFirst);
    return {
      user,
      db,
      ...catalog,
      settings: settings.find((s) => s.id === SETTINGS_ID) ?? defaultSettings(),
      active: sorted.find((w) => w.finishedAt === null) ?? null,
      finished: sorted.filter((w) => w.finishedAt !== null),
      routines: routines.toSorted((a, b) => a.sort - b.sort),
      plan: plans.find((p) => p.id === PLAN_ID) ?? null,
      overrides,
      change,
      sync: { status, unsynced: status === "local" ? 0 : unsynced, now: () => void run(true) },
    };
  }, [user, db, workouts, routines, custom, settings, plans, overrides, catalog, change, status, unsynced, run]);

  return store ? <StoreContext value={store}>{children}</StoreContext> : fallback;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore needs StoreProvider");
  return store;
}
