import AddIcon from "@mui/icons-material/AddRounded";
import RoutineIcon from "@mui/icons-material/FormatListBulletedRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useRef, useState } from "react";
import type { Routine, WorkoutEntry } from "@shared/schemas";
import { lastLogged } from "@/lib/editing";
import { useSheet } from "@/lib/hooks";
import { useCurrentInView } from "@/lib/inView";
import { recordSets } from "@/lib/liveRecords";
import { isDistance } from "@/lib/logText";
import { useNotify } from "@/lib/notify";
import { usePlanEntries } from "@/lib/start";
import { useStore } from "@/lib/store";
import { routineFrom, type RoutineTemplate } from "@/lib/templates";
import type { Saved } from "@/lib/training";
import { listNames } from "@/lib/weekText";
import type { WorkoutLog } from "@/lib/workoutLog";
import { EntryCard, type EntryActions } from "./EntryCard";
import { ExercisePicker } from "./ExercisePicker";
import { EmptyState } from "./Page";
import { RoutinePicker } from "./week/AddRoutine";

const SETS_FOR_ADDED_EXERCISE = 3;
const NO_RECORDS: ReadonlySet<number> = new Set();

/** The exercises, and everything that changes which ones there are. */
export function ExerciseList({ log, onSelect }: { log: WorkoutLog; onSelect(): void }) {
  const { settings, exerciseOf } = useStore();
  const { shown, target, isLive } = log;
  const planEntries = usePlanEntries();
  const picker = useSheet("add");
  const replacing = useSheet("replace");
  const [replacedId, setReplacedId] = useState<string | null>(null);
  const replaced = shown.entries.find((entry) => entry.id === replacedId);
  // Once everything is done, what was logged last stays open, so that its result can be read.
  const openId = target?.entryId ?? lastLogged(shown)?.entryId;
  const list = useRef<HTMLDivElement>(null);
  useCurrentInView(list, target ? `${target.entryId}/${target.index}` : null);

  const isCardio = (id: string) => isDistance(exerciseOf(id));
  const add = (exerciseIds: string[]) => {
    log.add(planEntries(exerciseIds.map((exerciseId) => ({ exerciseId, sets: isCardio(exerciseId) ? 1 : SETS_FOR_ADDED_EXERCISE }))));
    picker.hide();
  };
  const replaceWith = (exerciseId: string) => {
    const left = replaced?.sets.filter((set) => set.doneAt === null).length ?? 0;
    const [planned] = planEntries([{ exerciseId, sets: isCardio(exerciseId) ? 1 : left || SETS_FOR_ADDED_EXERCISE }]);
    if (replaced && planned) log.replace(replaced.id, planned);
    replacing.hide();
  };
  const routinePicker = useSheet("add-routine");
  const addRoutine = useAddRoutine(log);
  const actionsFor = useEntryActions(log, onSelect, (entryId) => {
    setReplacedId(entryId);
    replacing.show();
  });

  return (
    <Box ref={list} sx={{ flex: "1 0 6rem", minWidth: 0, minHeight: 0, overflowY: "auto", p: 2, pt: 1, display: "flex", flexDirection: "column", gap: 1.5 }}>
      {shown.entries.map((entry, i) => {
        const exercise = exerciseOf(entry.exerciseId);
        const selected = target?.entryId === entry.id ? target.index : null;
        return (
          <EntryCard
            key={entry.id}
            entry={entry}
            exercise={exercise}
            settings={settings}
            mode={log.modeOf(entry)}
            selected={selected}
            isOpen={entry.id === openId || !isLive}
            records={isLive ? recordSets(entry, exercise.metric, log.bestsOf(entry.exerciseId)) : NO_RECORDS}
            canMoveUp={i > 0}
            canMoveDown={i < shown.entries.length - 1}
            actions={actionsFor(entry)}
          />
        );
      })}
      {shown.entries.length === 0 ? (
        <EmptyState
          title="What are you starting with?"
          action={
            <Box sx={{ display: "grid", gap: 1.5, minWidth: "14rem" }}>
              <Button size="large" variant="contained" startIcon={<AddIcon />} onClick={picker.show}>
                Add exercise
              </Button>
              {isLive && (
                <Button size="large" variant="outlined" startIcon={<RoutineIcon />} onClick={routinePicker.show}>
                  Add routine
                </Button>
              )}
            </Box>
          }
        />
      ) : (
        <Box sx={{ flexShrink: 0, display: "flex", flexWrap: "wrap", gap: 1, "& > .MuiButton-root": { flex: "1 1 9.5rem", px: 0.5 } }}>
          <Button color="inherit" size="large" startIcon={<AddIcon />} onClick={picker.show}>
            Add exercise
          </Button>
          {isLive && (
            <Button color="inherit" size="large" startIcon={<RoutineIcon />} onClick={routinePicker.show}>
              Add routine
            </Button>
          )}
        </Box>
      )}
      <ExercisePicker open={picker.open} onClose={picker.hide} onAdd={add} />
      {isLive && (
        <RoutinePicker
          open={routinePicker.open}
          title="Add routine"
          blocked={(name, own) => (own && !own.items.length ? { note: "No exercises yet", reason: `${name} has no exercises yet. Add some to it in Routines.` } : undefined)}
          onPick={(routine) => {
            routinePicker.hide();
            addRoutine.own(routine);
          }}
          onPickReady={(template) => {
            routinePicker.hide();
            void addRoutine.ready(template);
          }}
          onClose={routinePicker.hide}
        />
      )}
      <ExercisePicker mode="replace" open={replacing.open} onClose={replacing.hide} onPick={replaceWith} insteadOf={replaced?.exerciseId} />
    </Box>
  );
}

/** Adds a routine to the workout, filled in from last time, and says which of its exercises were there already. */
function useAddRoutine({ shown, addRoutine }: WorkoutLog) {
  const { routines, change, exerciseOf } = useStore();
  const planEntries = usePlanEntries();
  const notify = useNotify();
  const own = (routine: Saved<Routine>) => {
    addRoutine(routine, planEntries(routine.items, routine.id));
    const planned = [...new Set(routine.items.map((item) => item.exerciseId))];
    const present = planned.filter((id) => shown.entries.some((entry) => entry.exerciseId === id));
    if (!present.length) return;
    const names = `${listNames(present.map((id) => exerciseOf(id).name))} ${present.length === 1 ? "was" : "were"} already here`;
    notify(present.length === planned.length ? `Nothing added. ${names}.` : `${routine.name} added. ${names}.`);
  };
  const ready = async (template: RoutineTemplate) => {
    const made = routineFrom(template, Math.max(0, ...routines.map((routine) => routine.sort + 1)));
    const { id, ...data } = made;
    // Only a workout that becomes this routine needs it to exist.
    if (!shown.entries.length) await change("routine", id, () => data);
    own(made);
  };
  return { own, ready };
}

/** What the buttons and the menu of one exercise do. Removing and skipping can be undone. */
function useEntryActions(log: WorkoutLog, onSelect: () => void, onReplace: (entryId: string) => void): (entry: WorkoutEntry) => EntryActions {
  const { exerciseOf } = useStore();
  const notify = useNotify();
  return (entry) => {
    const exercise = exerciseOf(entry.exerciseId);
    const { name } = exercise;
    const hasOpenSets = entry.sets.some((set) => set.doneAt === null);
    const skip = () => {
      log.skip(entry.id);
      notify(`${name} skipped for today`, () => log.unskip(entry.id));
    };
    return {
      select: (index) => {
        log.select({ entryId: entry.id, index });
        onSelect();
      },
      addSet: () => log.addSet(entry.id),
      removeSelected: () => notify(isDistance(exercise) ? "Part removed" : "Set removed", log.removeSelected()),
      move: (by) => log.move(entry.id, by),
      replace: () => onReplace(entry.id),
      skip: log.isLive && hasOpenSets && !entry.skipped ? skip : undefined,
      unskip: entry.skipped ? () => log.unskip(entry.id) : undefined,
      remove: () => notify(`${name} removed`, log.removeExercise(entry.id)),
    };
  };
}
