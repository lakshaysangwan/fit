import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { useNavigate } from "react-router";
import type { Routine, Workout } from "@shared/schemas";
import { SUMS } from "@/lib/figures";
import { useSheet } from "@/lib/hooks";
import { isDistance } from "@/lib/logText";
import { nameAndPlace } from "@/lib/parts";
import { additionsTo, withAdditions, type Addition } from "@/lib/routineUpdate";
import { UNPLANNED_NAME } from "@/lib/start";
import { useStore } from "@/lib/store";
import { sessionsFrom, totalsOf, type Totals } from "@/lib/totals";
import { finishWorkout, formatMeasure, type Saved } from "@/lib/training";
import { formatMinutes } from "@/lib/units";
import { forgetWorkout } from "@/lib/workoutLog";
import { ConfirmDialog } from "./ConfirmDialog";
import { Figure } from "./Figure";

interface Props {
  workout: Saved<Workout>;
  open: boolean;
  onClose(): void;
}

/** Shows what was done and asks for a name. Nothing is saved until the button in here is tapped. */
export function FinishWorkout({ workout, open, onClose }: Props) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="finish-title" sx={{ "& .MuiDialog-paper": { m: 2, width: "calc(100% - 32px)" } }}>
      <FinishForm workout={workout} onClose={onClose} />
    </Dialog>
  );
}

function FinishForm({ workout, onClose }: Omit<Props, "open">) {
  const { change, routines, exerciseOf } = useStore();
  const navigate = useNavigate();
  const discard = useSheet("discard");
  const [openedAt] = useState(() => Date.now());
  const [name, setName] = useState(() => suggestedName(workout, (id) => nameAndPlace(exerciseOf(id).name).name));
  const [notes, setNotes] = useState(workout.notes);
  const [updatesRoutine, setUpdatesRoutine] = useState(false);
  const finished = finishWorkout(workout, openedAt);
  const routine = routines.find((r) => r.id === workout.routineId);
  const additions = routine ? additionsTo(routine, workout, (id) => exerciseOf(id).metric) : [];

  const save = async () => {
    if (routine && updatesRoutine) await change("routine", routine.id, (current) => current && withAdditions(current, additions));
    // Last, because this page has nothing to show once the workout is finished, and would go to Today by itself.
    await change("workout", workout.id, (current) => current && finishWorkout({ ...current, name: name.trim() || workout.name, notes: notes.trim() }, openedAt));
    await navigate(`/history/${workout.id}`, { replace: true, state: { justFinished: true } });
    forgetWorkout();
  };
  const leave = useCancelWorkout(workout);

  return (
    <>
      <DialogTitle id="finish-title" variant="h2">
        Finish workout
      </DialogTitle>
      <DialogContent sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2, pb: 1 }}>
        {finished && <Figures workout={{ ...finished, id: workout.id }} />}
        <LeftOut workout={workout} />
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} sx={{ mt: 1 }} slotProps={{ htmlInput: { maxLength: 80 } }} />
        <TextField label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} multiline minRows={2} slotProps={{ htmlInput: { maxLength: 2_000 } }} />
        {routine && additions.length > 0 && <UpdateRoutine routine={routine} additions={additions} checked={updatesRoutine} onChange={setUpdatesRoutine} />}
        <Button size="large" variant="contained" onClick={() => void save()}>
          Save workout
        </Button>
      </DialogContent>
      <DialogActions sx={{ px: 2, pb: 2, pt: 0, justifyContent: "space-between" }}>
        <Button color="error" onClick={discard.show}>
          Discard
        </Button>
        <Button color="inherit" onClick={onClose}>
          Keep going
        </Button>
      </DialogActions>
      <ConfirmDialog
        open={discard.open}
        title="Discard this workout?"
        text="Everything you logged in it will be deleted."
        confirm="Discard"
        cancel="Keep it"
        onConfirm={() => void leave()}
        onCancel={discard.hide}
      />
    </>
  );
}

/** Throws the workout away and goes back to Today. */
export function useCancelWorkout(workout: Saved<Workout>): () => Promise<void> {
  const { change } = useStore();
  const navigate = useNavigate();
  return async () => {
    await change("workout", workout.id, () => null);
    await navigate("/", { replace: true });
    forgetWorkout();
  };
}

/** A workout that was not planned gets the name of the first exercise that was done. */
function suggestedName({ name, routineId, entries }: Workout, nameOf: (exerciseId: string) => string): string {
  const first = entries.find((entry) => entry.sets.some((set) => set.doneAt !== null));
  return name === UNPLANNED_NAME && !routineId && first ? nameOf(first.exerciseId) : name;
}

/** What the workout comes to: the sets, the time, and how much or how far. For a run its pace says more than one set. */
function Figures({ workout }: { workout: Saved<Workout> }) {
  const { settings, exerciseOf } = useStore();
  const totals = totalsOf(sessionsFrom([workout], exerciseOf));
  const isOnlyDistance = workout.entries.every((entry) => isDistance(exerciseOf(entry.exerciseId)));
  const time = { label: "Time", value: formatMinutes(totals.trainedS * 1_000) };
  const show = (key: "sets" | "lifted" | "distance" | "reps", label: string) => ({ label, value: SUMS[key].format(SUMS[key].of(totals), settings) });
  const pace = (average: number) => ({ label: "Average pace", value: formatMeasure(average, "pace", settings) });
  const amount = (of: Totals) => (of.liftedG ? [show("lifted", "Total weight")] : of.distanceM ? [show("distance", "Distance")] : of.reps ? [show("reps", "Reps")] : []);
  const figures = isOnlyDistance ? [...amount(totals), time, ...(totals.pace ? [pace(totals.pace)] : [])] : [show("sets", "Sets"), time, ...amount(totals)];
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", columnGap: 2, rowGap: 1 }}>
      {figures.map((figure) => (
        <Figure key={figure.label} {...figure} />
      ))}
    </Box>
  );
}

/** Says what is not going to be saved. The next part of a run and skipped exercises are not news. */
function LeftOut({ workout }: { workout: Workout }) {
  const { exerciseOf } = useStore();
  const planned = workout.entries.filter((entry) => !entry.skipped && !isDistance(exerciseOf(entry.exerciseId)));
  const left = planned.reduce((count, entry) => count + entry.sets.filter((set) => set.doneAt === null).length, 0);
  if (!left) return null;
  return <Typography sx={{ color: "text.secondary" }}>{left === 1 ? "The set you have not done is left out." : `The ${left} sets you have not done are left out.`}</Typography>;
}

interface UpdateProps {
  routine: Routine;
  additions: Addition[];
  checked: boolean;
  onChange(checked: boolean): void;
}

function UpdateRoutine({ routine, additions, checked, onChange }: UpdateProps) {
  const { exerciseOf } = useStore();
  const what = additions.map(({ exerciseId, sets, isNew }) => `${exerciseOf(exerciseId).name}${isNew ? "" : `, ${sets} sets`}`).join("; ");
  return (
    <FormControlLabel
      control={<Checkbox checked={checked} onChange={(_, next) => onChange(next)} />}
      label={
        <>
          Also add to the routine {routine.name}
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {what}
          </Typography>
        </>
      }
      sx={{ alignItems: "flex-start", mr: 0, "& .MuiFormControlLabel-label": { pt: 1, minWidth: 0 } }}
    />
  );
}
