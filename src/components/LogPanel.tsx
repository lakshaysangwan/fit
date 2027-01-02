import CheckIcon from "@mui/icons-material/CheckRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import type { Theme } from "@mui/material/styles";
import { useEffect, useRef, type KeyboardEvent, type SyntheticEvent } from "react";
import type { Exercise, Settings, WorkoutSet } from "@shared/schemas";
import type { Draft } from "@/lib/drafts";
import { missingIn } from "@/lib/logText";
import { activityOf, type RunMode } from "@/lib/parts";
import { useStopwatch } from "@/lib/stopwatch";
import { RUN_PLACES } from "@/lib/templates";
import { hasKeyboard } from "@/lib/viewport";
import { SetExtras } from "./SetExtras";
import { SetFields } from "./SetFields";

interface Props {
  exercise: Exercise;
  settings: Settings;
  /** The stored set with everything that was typed since. */
  value: WorkoutSet;
  /** Changes when another set is opened. */
  setKey: string;
  /** What is logged, such as "set 2" or "run". */
  name: string;
  mode: RunMode;
  /** Left out once a run is under way. */
  onMode?(mode: RunMode): void;
  /** Where a run is done, as the id of its exercise. */
  placeId: string;
  /** Left out for anything but a plain run, and once it is under way. */
  onPlace?(exerciseId: string): void;
  onEndRun?(): void;
  /** What was logged a moment ago, in words. Nothing can be logged while this is shown. */
  justLogged: string | null;
  isCompact: boolean;
  /** Keeps only what numbers are typed in and the button, for a small phone with its keyboard open. */
  isBare: boolean;
  /** Each time this goes up, the cursor goes to the first field. */
  focusCount: number;
  onEdit(part: Draft): void;
  onLog(values: WorkoutSet, isFromKeyboard: boolean): void;
  onUnlog(): void;
}

/** The set being done right now: last time's numbers, filled in, one tap from logged. */
export function LogPanel(props: Props) {
  const { exercise, value, setKey, mode, justLogged, isCompact, isBare, focusCount, placeId, onPlace, onMode, onEdit } = props;
  const form = useRef<HTMLFormElement>(null);
  const stopwatch = useStopwatch(setKey);
  const filled = stopwatch.elapsedS === null ? value : { ...value, durationS: stopwatch.elapsedS };
  const missing = missingIn(filled, exercise, mode);

  useEffect(() => {
    if (focusCount > 0) form.current?.querySelector("input")?.focus();
  }, [focusCount]);

  const submit = (isFromKeyboard: boolean) => {
    if (justLogged) return;
    if (missing.length) return focusEmpty(form.current!);
    // Logging by touch is the end of typing, so the phone's keyboard goes away.
    if (!hasKeyboard()) (document.activeElement as HTMLElement | null)?.blur();
    props.onLog(stopwatch.elapsedS === null ? value : { ...value, durationS: stopwatch.stop() }, isFromKeyboard);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement) || !isFromHere(event)) return;
    event.preventDefault();
    if (event.repeat) return;
    const inputs = [...form.current!.querySelectorAll("input")];
    const next = inputs[inputs.indexOf(event.target) + 1];
    // A phone's keyboard has "next" on that key until the last field. A real keyboard logs from anywhere.
    if (next && !hasKeyboard()) next.focus();
    else submit(true);
  };

  return (
    <Box
      component="form"
      ref={form}
      onKeyDown={onKeyDown}
      onSubmit={(event: React.FormEvent) => {
        event.preventDefault();
        if (isFromHere(event)) submit(false);
      }}
      sx={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}
    >
      {onPlace && !isBare && <PlaceSwitch placeId={placeId} onChange={onPlace} />}
      {onMode && !isBare && <RunModeSwitch exercise={exercise} mode={mode} onChange={onMode} />}
      <SetFields key={setKey + mode} {...props} stopwatch={stopwatch} isCompact={isCompact} onChange={onEdit} />
      <SetExtras {...props} onChange={onEdit} />
      <Box sx={alwaysInView}>
        <LogButtons {...props} missing={missing} isTiming={stopwatch.elapsedS !== null} />
      </Box>
    </Box>
  );
}

/** With very large text the panel scrolls, and the button to log stays at its bottom. The shadow hides what passes below it. */
const alwaysInView = {
  position: "sticky",
  bottom: 0,
  zIndex: 1,
  display: "grid",
  bgcolor: "surface.panel",
  boxShadow: (theme: Theme) => `0 max(16px, env(safe-area-inset-bottom)) 0 ${theme.vars!.palette.surface.panel}`,
};

/** Side by side, or below each other when the text is large. */
const halfWidth = { flex: "1 1 9.5rem", px: 1 };

/** React also passes on what happens in the sheets opened from here. Adding a plate size must not log a set. */
const isFromHere = ({ currentTarget, target }: SyntheticEvent) => currentTarget.contains(target as Node);

/** Puts the cursor where something is still missing. Hours may stay empty. */
function focusEmpty(form: HTMLFormElement): void {
  const inputs = [...form.querySelectorAll("input")];
  (inputs.find((input) => input.value === "" && input.name !== "hours") ?? inputs[0])?.focus();
}

function PlaceSwitch({ placeId, onChange }: { placeId: string; onChange(exerciseId: string): void }) {
  return (
    <ToggleButtonGroup exclusive fullWidth aria-label="Where you run" value={placeId} onChange={(_, next: string | null) => next && onChange(next)}>
      {RUN_PLACES.map(({ exerciseId, label }) => (
        <ToggleButton key={exerciseId} value={exerciseId}>
          {label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

function RunModeSwitch({ exercise, mode, onChange }: { exercise: Exercise; mode: RunMode; onChange(mode: RunMode): void }) {
  return (
    <ToggleButtonGroup exclusive fullWidth aria-label="How to write it down" value={mode} onChange={(_, next: RunMode | null) => next && onChange(next)}>
      <ToggleButton value="whole">Whole {activityOf(exercise.name)}</ToggleButton>
      <ToggleButton value="parts">In parts, by speed</ToggleButton>
    </ToggleButtonGroup>
  );
}

function LogButtons({ value, name, justLogged, missing, isTiming, onUnlog }: Props & { missing: string[]; isTiming: boolean }) {
  if (value.doneAt !== null && !justLogged) {
    return (
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        <Button size="large" variant="outlined" color="inherit" onClick={onUnlog} sx={{ ...halfWidth, borderColor: "surface.outlineStrong" }}>
          Mark as not done
        </Button>
        <Button type="submit" size="large" variant="contained" sx={halfWidth}>
          Save changes
        </Button>
      </Box>
    );
  }
  const isReady = isTiming || missing.length === 0;
  const text = isTiming ? `Stop and log ${name}` : isReady ? `Log ${name}` : `Enter ${missing.join(" and ")}`;
  return (
    <Button
      type="submit"
      size="large"
      variant="contained"
      color={isReady || justLogged ? "primary" : "inherit"}
      startIcon={justLogged ? <CheckIcon /> : undefined}
      sx={isReady || justLogged ? undefined : { bgcolor: "surface.control", color: "text.primary" }}
    >
      {justLogged ?? text}
    </Button>
  );
}
