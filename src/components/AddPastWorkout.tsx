import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import { useState } from "react";
import { useNavigate } from "react-router";
import { newId } from "@/lib/editing";
import { suggestedDetails, withDetails, type WorkoutDetails } from "@/lib/pastWorkout";
import { UNPLANNED_NAME, usePlanEntries } from "@/lib/start";
import { useStore } from "@/lib/store";
import { DetailFields, useDetailsForm } from "./DetailFields";

const SOMETHING_ELSE = "";

interface Props {
  open: boolean;
  onClose(): void;
}

/** Writes down a workout that was done but not logged: first when it was, then its sets on the editing page. */
export function AddPastWorkout({ open, onClose }: Props) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <Form onClose={onClose} />
    </Dialog>
  );
}

function Form({ onClose }: Omit<Props, "open">) {
  const { routines, finished, change } = useStore();
  const planEntries = usePlanEntries();
  const navigate = useNavigate();
  const usable = routines.filter((routine) => routine.items.length > 0);
  const [routineId, setRoutineId] = useState(usable[0]?.id ?? SOMETHING_ELSE);
  const routine = usable.find(({ id }) => id === routineId);

  const create = async (details: WorkoutDetails) => {
    const id = newId();
    const blank = { name: "", startedAt: 0, finishedAt: 0, routineId: routine?.id ?? null, notes: "", entries: routine ? planEntries(routine.items, routine.id) : [] };
    await change("workout", id, () => withDetails(blank, { ...details, name: routine?.name ?? details.name }));
    // In place of the dialog, so that going back leads to the history and not to an old form.
    await navigate(`/history/${id}/edit`, { replace: true, state: { isNew: true } });
  };
  const form = useDetailsForm(() => ({ ...suggestedDetails(finished[0], Date.now()), name: UNPLANNED_NAME }), (details) => void create(details));

  return (
    <form noValidate onSubmit={form.onSubmit}>
      <DialogTitle>Add a past workout</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 2, pt: "8px !important" }}>
        {usable.length > 0 && (
          <TextField select label="Which workout" value={routineId} onChange={(event) => setRoutineId(event.target.value)} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
            {usable.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
            <option value={SOMETHING_ELSE}>Something else</option>
          </TextField>
        )}
        <DetailFields details={form.details} problems={form.problems} onChange={form.change} hasName={!routine} />
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="contained">
          Add its sets
        </Button>
      </DialogActions>
    </form>
  );
}
