import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import type { Workout } from "@shared/schemas";
import { detailsOf, withDetails } from "@/lib/pastWorkout";
import { useStore } from "@/lib/store";
import type { Saved } from "@/lib/training";
import { DetailFields, useDetailsForm } from "./DetailFields";

interface Props {
  workout: Saved<Workout>;
  open: boolean;
  onClose(): void;
}

/** Corrects the name, the day, the time and the notes of a finished workout. */
export function EditDetails({ workout, open, onClose }: Props) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <Form workout={workout} onClose={onClose} />
    </Dialog>
  );
}

function Form({ workout, onClose }: Omit<Props, "open">) {
  const { change } = useStore();
  const { details, problems, change: edit, onSubmit } = useDetailsForm(() => detailsOf(workout), (next) => {
    void change("workout", workout.id, (current) => current && withDetails(current, next));
    onClose();
  });
  return (
    <form noValidate onSubmit={onSubmit}>
      <DialogTitle>Edit details</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 2, pt: "8px !important" }}>
        <DetailFields details={details} problems={problems} onChange={edit} />
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="contained">
          Save
        </Button>
      </DialogActions>
    </form>
  );
}
