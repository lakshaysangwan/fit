import { useCallback, useMemo } from "react";
import type { RecordData } from "@shared/schemas";
import { useNow } from "./hooks";
import { useNotify } from "./notify";
import type { Edit, PlanChange } from "./planning";
import { useStore } from "./store";
import { agendaOf, readWeek, type AgendaItem } from "./week";

const MINUTE_MS = 60_000;

/** This week as it stands now, with the names that go with it. Moves on by itself at midnight. */
export function useWeek() {
  const { plan, overrides, routines, finished } = useStore();
  const now = useNow(MINUTE_MS);
  const sources = useMemo(() => ({ plan, overrides, routines, finished }), [plan, overrides, routines, finished]);
  const week = useMemo(() => readWeek(sources, now), [sources, now]);
  const agenda = useMemo(() => agendaOf(week), [week]);
  const nameOf = useCallback((routineId: string) => routines.find((r) => r.id === routineId)?.name ?? "", [routines]);
  /** A done session has the name it was saved under, which can differ from its routine's. */
  const titleOf = useCallback(
    (item: AgendaItem) => (item.workoutId === null ? nameOf(item.routineId ?? "") : (finished.find((w) => w.id === item.workoutId)?.name ?? "")),
    [finished, nameOf],
  );
  const hasPlan = [...week.days, ...week.nextWeek].some((ids) => ids.length > 0);
  return { now, sources, week, agenda, hasPlan, nameOf, titleOf };
}

/** Saves a changed week and says so, with one Undo for all of it. Done once it is saved on this device. */
export function useSavePlan(): (change: PlanChange, message: string) => Promise<void> {
  const { change, db } = useStore();
  const notify = useNotify();
  return useCallback(
    async ({ edits, undo }, message) => {
      // All at once, so no screen ever sees a plan without its routines.
      const write = (list: Edit[]) =>
        db.transaction("rw", db.records, async () => {
          for (const { kind, id, data } of list) await change(kind, id, () => data as RecordData[typeof kind] | null);
        });
      notify(message, () => void write(undo));
      await write(edits);
    },
    [change, db, notify],
  );
}
