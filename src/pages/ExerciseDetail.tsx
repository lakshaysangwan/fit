import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { EmptyState, Page } from "@/components/Page";
import { ProgressDetail } from "@/components/ProgressDetail";
import { useSheet } from "@/lib/hooks";
import { useTraining } from "@/lib/progress";
import { statsFor } from "@/lib/stats";
import { useStore } from "@/lib/store";
import { outingOf, type Session } from "@/lib/totals";

const MAX_NAME = 80;
const NEVER_DONE: Session[] = [];

export function ExerciseDetail() {
  const { id = "" } = useParams();
  return <Detail key={id} id={id} />;
}

function Detail({ id }: { id: string }) {
  const { exerciseOf, isCustom } = useStore();
  const { byExercise } = useTraining();
  const rename = useSheet("rename");
  const { name, metric } = exerciseOf(id);
  const ever = byExercise.get(id) ?? NEVER_DONE;
  const stats = useMemo(() => statsFor(metric, id, ever), [metric, id, ever]);
  const isRun = outingOf(id) === "run";
  const action = isCustom(id) && <Button onClick={rename.show}>Rename</Button>;
  return (
    <>
      {ever.length ? (
        <ProgressDetail title={name} action={action} stats={stats} ever={ever} what={isRun ? "runs" : "workouts"} sessionsTitle={isRun ? "Every run" : "Every time you did it"} />
      ) : (
        <NeverDone name={name} action={action} />
      )}
      <Dialog open={rename.open} onClose={rename.hide} fullWidth maxWidth="xs">
        <RenameForm id={id} onClose={rename.hide} />
      </Dialog>
    </>
  );
}

function NeverDone({ name, action }: { name: string; action: ReactNode }) {
  return (
    <Page title={name} back="/progress" action={action}>
      <EmptyState
        title="Not done yet"
        action={
          <Button size="large" variant="contained" component={Link} to="/">
            Go to today
          </Button>
        }
      >
        <Typography>Its figures and chart start with your first workout that has it.</Typography>
      </EmptyState>
    </Page>
  );
}

function RenameForm({ id, onClose }: { id: string; onClose(): void }) {
  const { exerciseOf, change } = useStore();
  const [name, setName] = useState(exerciseOf(id).name);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    await change("exercise", id, (current) => current && { ...current, name: name.trim() });
    onClose();
  };
  return (
    <form onSubmit={(event) => void save(event)}>
      <DialogTitle>Rename exercise</DialogTitle>
      <DialogContent>
        <TextField autoFocus fullWidth label="Name" value={name} onChange={(e) => setName(e.target.value)} sx={{ mt: 1 }} slotProps={{ htmlInput: { maxLength: MAX_NAME } }} />
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={!name.trim()}>
          Save
        </Button>
      </DialogActions>
    </form>
  );
}
