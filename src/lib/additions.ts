import type { Routine, Workout } from "@shared/schemas";
import { PLAN_ID, type Plan, type WeekOverride } from "@shared/plan";
import type { LocalRecord } from "./db";
import { arrivingWeek } from "./planning";
import type { Saved } from "./training";
import { weekIdAt } from "./week";
import { listNames } from "./weekText";

type Row = LocalRecord;
export const isLive = (row: Row | undefined): row is Row => !!row?.data;

/** The same text for the same content, whatever the order of the keys. Where a routine stands in the list does not count. */
function contentOf({ kind, data }: Pick<Row, "kind" | "data">): string {
  const content = kind === "routine" ? { ...(data as Routine), sort: 0 } : data;
  const sorted = (_key: string, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => a.localeCompare(b))) : value;
  return JSON.stringify([kind, content], sorted);
}

const MAX_ID_LENGTH = 80;

export interface Source {
  /** Starts the new id of a record whose own id stands for something else here. */
  name: "guest" | "backup";
  /** Whether what is here under the same id is the same thing. Then it stays as it is, and nothing is added. */
  isSame(here: Row, row: Row): boolean;
}
/** A guest and an account have nothing to do with each other, so only the same content is the same thing. */
export const FROM_GUEST: Source = { name: "guest", isSame: (here, row) => contentOf(here) === contentOf(row) };
/** A backup holds earlier versions of what is here. One that was changed since is not missing. */
export const FROM_BACKUP: Source = { name: "backup", isSame: (here, row) => here.kind === row.kind };

/**
 * The records to write so that `hereRows` also holds what `rows` has. Nothing that is here changes: its settings and plan
 * win, and something else under the same id makes the new record take another one.
 */
export function additionsTo(hereRows: Row[], rows: Row[], now: number, { name, isSame }: Source): Row[] {
  const taken = new Map(hereRows.map((row) => [row.id, row]));
  const additions: Row[] = [];
  const newIds = new Map<string, string>();
  const idOf = (id: string) => newIds.get(id) ?? id;
  const ofKind = <K extends Row["kind"]>(kind: K) => rows.filter((row): row is Row & LocalRecord<K> => row.kind === kind && isLive(row));

  const add = (row: Row) => {
    const added: Row = { ...row, updatedAt: Math.max(now, (taken.get(row.id)?.updatedAt ?? 0) + 1), dirty: 1 };
    additions.push(added);
    taken.set(row.id, added);
  };
  const addOrReuse = (row: Row) => {
    let { id } = row;
    // The same order every time, so that a repeat finds what an earlier try has added.
    for (let n = 1, current = taken.get(id); isLive(current) && !isSame(current, row); n++) {
      id = `${name}${n}-${row.id}`.slice(0, MAX_ID_LENGTH);
      current = taken.get(id);
    }
    newIds.set(row.id, id);
    if (!isLive(taken.get(id))) add({ ...row, id });
  };
  const addIfFree = (row: Row) => void (isLive(taken.get(row.id)) || add(row));

  // What others point at comes first, because they have to follow a new id.
  const ownExercises = new Map(hereRows.filter((row) => row.kind === "exercise" && isLive(row)).map((row) => [contentOf(row), row.id]));
  for (const row of ofKind("exercise")) {
    const same = ownExercises.get(contentOf(row));
    if (same) newIds.set(row.id, same);
    else addOrReuse(row);
  }
  const sorts = hereRows.flatMap((row) => (row.kind === "routine" && isLive(row) ? [(row.data as Routine).sort + 1] : []));
  const firstSort = Math.max(0, ...sorts);
  for (const row of ofKind("routine")) {
    const items = row.data!.items.map((item) => ({ ...item, exerciseId: idOf(item.exerciseId) }));
    addOrReuse({ ...row, data: { ...row.data!, sort: firstSort + row.data!.sort, items } });
  }
  for (const row of ofKind("workout")) {
    const { routineId, entries } = row.data!;
    addOrReuse({
      ...row,
      data: { ...row.data!, routineId: routineId && idOf(routineId), entries: entries.map((entry) => ({ ...entry, exerciseId: idOf(entry.exerciseId) })) },
    });
  }
  ofKind("settings").forEach(addIfFree);
  const withNewIds = (row: Row & LocalRecord<"plan" | "week">): Row => ({ ...row, data: { days: row.data!.days.map((day) => day.map(idOf)) } });
  const plan = ofKind("plan").map(withNewIds)[0];
  const ownPlan = taken.get(PLAN_ID);
  // Single weeks are changes to their own plan. Beside another plan they would only put sessions in the wrong place.
  if (isLive(ownPlan) && !(plan && contentOf(plan) === contentOf(ownPlan))) return additions;
  // A week of its own that is here already has its own order, and keeps it.
  const weekId = weekIdAt(now);
  const arrives = !!plan && !isLive(ownPlan) && !isLive(taken.get(weekId));
  const weeks = ofKind("week").map(withNewIds);
  weeks.filter((week) => !(arrives && week.id === weekId)).forEach(addIfFree);
  if (!arrives) {
    if (plan) addIfFree(plan);
    return additions;
  }
  add(plan);
  // Days of this week that were over before the plan arrived are not missed.
  const live = <T extends object>(kind: Row["kind"]) => [...taken.values()].flatMap((row) => (row.kind === kind && isLive(row) ? [{ ...row.data, id: row.id } as Saved<T>] : []));
  const ownOrder = weeks.find((week) => week.id === weekId);
  const overrides = ownOrder ? [{ ...(ownOrder.data as WeekOverride), id: weekId }] : [];
  const data = arrivingWeek({ plan: plan.data as Plan, overrides, routines: live<Routine>("routine"), finished: live<Workout>("workout") }, now);
  if (data) add({ id: weekId, kind: "week", data, updatedAt: now, dirty: 1 });
  return additions;
}

const COUNTED: [LocalRecord["kind"], string][] = [
  ["workout", "workout"],
  ["routine", "routine"],
  ["exercise", "exercise of your own"],
];
const plural = (word: string) => word.replace(/^\w+/, "$&s");

/** "84 workouts, 5 routines and a weekly plan". Empty for nothing. */
export function inWords(rows: Pick<Row, "kind">[]): string {
  const has = (kind: Row["kind"]) => rows.filter((row) => row.kind === kind).length;
  const counts = COUNTED.flatMap(([kind, word]) => {
    const n = has(kind);
    return n === 0 ? [] : [`${n.toLocaleString()} ${n === 1 ? word : plural(word)}`];
  });
  // Single weeks belong to the plan, and are worth a mention only when they come without it.
  const plan = has("plan") ? ["a weekly plan"] : has("week") ? ["changes to single weeks"] : [];
  return listNames([...counts, ...plan, ...(has("settings") ? ["settings"] : [])]);
}
