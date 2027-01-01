import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormLabel from "@mui/material/FormLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { exerciseSchema, type Metric } from "@shared/schemas";
import { newId } from "@/lib/editing";
import { useStore } from "@/lib/store";

const METRIC_CHOICES: { metric: Metric; label: string; example: string }[] = [
  { metric: "weight_reps", label: "Weight and reps", example: "Barbells, dumbbells and machines" },
  { metric: "reps", label: "Reps", example: "Pull-ups and dips, with or without added weight" },
  { metric: "duration", label: "Time", example: "Planks, stretches and classes" },
  { metric: "distance_duration", label: "Distance and time", example: "Runs, rides and swims" },
];

interface Props {
  open: boolean;
  name: string;
  onClose(): void;
  /** Called once the rest of the app knows the new exercise. */
  onCreated(id: string): void;
}

export function CreateExercise({ open, name, onClose, onCreated }: Props) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="create-exercise-title">
      <CreateForm name={name} onClose={onClose} onCreated={onCreated} />
    </Dialog>
  );
}

/** Saves the exercise, and hands it on when the store has it too, which is a moment later. */
function useCreate(onCreated: (id: string) => void) {
  const { change, isCustom } = useStore();
  const [id, setId] = useState<string>();
  const handOn = useEffectEvent(onCreated);
  const isReady = id !== undefined && isCustom(id);
  useEffect(() => {
    if (isReady) handOn(id);
  }, [isReady, id]);
  const create = async (input: { name: string; metric: Metric }): Promise<string | undefined> => {
    const parsed = exerciseSchema.safeParse({ ...input, muscle: input.metric === "distance_duration" ? "cardio" : "", equipment: "" });
    if (!parsed.success) return parsed.error.issues[0]?.message;
    const created = newId();
    await change("exercise", created, () => parsed.data);
    setId(created);
  };
  return { create, isBusy: id !== undefined };
}

function CreateForm({ name: initialName, onClose, onCreated }: Omit<Props, "open">) {
  const { create, isBusy } = useCreate(onCreated);
  const [name, setName] = useState(initialName);
  const [metric, setMetric] = useState<Metric>("weight_reps");
  const [error, setError] = useState<string>();
  const nameField = useRef<HTMLInputElement>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    const problem = await create({ name, metric });
    setError(problem);
    if (problem) nameField.current?.focus();
  };
  const rename = (next: string) => {
    setName(next);
    setError(undefined);
  };
  return (
    <form noValidate onSubmit={(e) => void submit(e)}>
      <DialogTitle id="create-exercise-title">Create exercise</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 3 }}>
        <TextField label="Name" value={name} onChange={(e) => rename(e.target.value)} inputRef={nameField} autoFocus={!initialName} error={!!error} helperText={error} sx={{ mt: 1 }} slotProps={{ htmlInput: { maxLength: 80 } }} />
        <MetricChoice value={metric} onChange={setMetric} />
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="contained">
          Create
        </Button>
      </DialogActions>
    </form>
  );
}

function MetricChoice({ value, onChange }: { value: Metric; onChange(metric: Metric): void }) {
  return (
    <FormControl>
      <FormLabel>What do you write down?</FormLabel>
      <RadioGroup value={value} onChange={(e) => onChange(e.target.value as Metric)}>
        {METRIC_CHOICES.map(({ metric, label, example }) => (
          <FormControlLabel
            key={metric}
            value={metric}
            control={<Radio />}
            sx={{ py: 0.75 }}
            label={
              <Box component="span" sx={{ display: "grid" }}>
                {label}
                <Typography variant="body2" component="span" sx={{ color: "text.secondary" }}>
                  {example}
                </Typography>
              </Box>
            }
          />
        ))}
      </RadioGroup>
    </FormControl>
  );
}
