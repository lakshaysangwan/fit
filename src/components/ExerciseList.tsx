import AddIcon from "@mui/icons-material/AddRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useRef, useState } from "react";
import type { WorkoutEntry } from "@shared/schemas";
import { lastLogged } from "@/lib/editing";
import { useSheet } from "@/lib/hooks";
import { useCurrentInView } from "@/lib/inView";
import { recordSets } from "@/lib/liveRecords";
import { isDistance } from "@/lib/logText";
import { useNotify } from "@/lib/notify";
import { usePlanEntries } from "@/lib/start";
import { useStore } from "@/lib/store";
import type { WorkoutLog } from "@/lib/workoutLog";
import { EntryCard, type EntryActions } from "./EntryCard";
import { ExercisePicker } from "./ExercisePicker";
import { EmptyState } from "./Page";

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
            <Button size="large" variant="contained" startIcon={<AddIcon />} onClick={picker.show}>
              Add exercise
            </Button>
          }
        />
      ) : (
        <Button color="inherit" size="large" startIcon={<AddIcon />} onClick={picker.show} sx={{ flexShrink: 0 }}>
          Add exercise
        </Button>
      )}
      <ExercisePicker open={picker.open} onClose={picker.hide} onAdd={add} />
      <ExercisePicker mode="replace" open={replacing.open} onClose={replacing.hide} onPick={replaceWith} insteadOf={replaced?.exerciseId} />
    </Box>
  );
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
