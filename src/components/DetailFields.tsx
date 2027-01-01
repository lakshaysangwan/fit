import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import { useState, type FormEvent } from "react";
import { toFields } from "@/lib/dates";
import { problemsIn, type DetailProblems, type WorkoutDetails } from "@/lib/pastWorkout";

const MAX_NAME = 80;
const MAX_NOTES = 2_000;
const MAX_MINUTES_DIGITS = 4;

/** The state of a form that starts with these details. Submitting checks them, and puts the cursor in the first field that is wrong. */
export function useDetailsForm(initial: () => WorkoutDetails, onSave: (details: WorkoutDetails) => void) {
  const [details, setDetails] = useState(initial);
  const [problems, setProblems] = useState<DetailProblems>({});
  const change = (part: Partial<WorkoutDetails>) => {
    setDetails((current) => ({ ...current, ...part }));
    setProblems((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !(field in part))));
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = problemsIn(details, Date.now());
    const [first] = Object.keys(found);
    setProblems(found);
    if (first) (event.currentTarget.elements.namedItem(first) as HTMLElement | null)?.focus();
    else onSave(details);
  };
  return { details, problems, change, onSubmit };
}

interface Props {
  details: WorkoutDetails;
  problems: DetailProblems;
  onChange(part: Partial<WorkoutDetails>): void;
  /** Off while a routine gives the name. */
  hasName?: boolean;
}

/** When a past workout was, how long it took, and what it was called. */
export function DetailFields({ details, problems, onChange, hasName = true }: Props) {
  const field = (name: keyof WorkoutDetails, label: string) => ({
    name,
    label,
    value: details[name],
    error: !!problems[name],
    helperText: problems[name],
    onChange: (event: { target: { value: string } }) => onChange({ [name]: event.target.value }),
  });
  const alwaysSmallLabel = { inputLabel: { shrink: true } };
  const [today] = useState(() => toFields(Date.now()).date);
  return (
    <>
      {hasName && <TextField {...field("name", "Name")} slotProps={{ htmlInput: { maxLength: MAX_NAME } }} />}
      {/* A date is longer than a time. Where both do not fit whole, they go below each other. */}
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
        <TextField {...field("date", "Date")} type="date" sx={{ flex: "1.4 1 9rem" }} slotProps={{ ...alwaysSmallLabel, htmlInput: { max: today } }} />
        <TextField {...field("time", "Started at")} type="time" sx={{ flex: "1 1 6.5rem" }} slotProps={alwaysSmallLabel} />
      </Box>
      <TextField {...field("minutes", "Length in minutes")} slotProps={{ htmlInput: { inputMode: "numeric", maxLength: MAX_MINUTES_DIGITS } }} />
      <TextField {...field("notes", "Notes")} multiline minRows={2} slotProps={{ htmlInput: { maxLength: MAX_NOTES } }} />
    </>
  );
}
