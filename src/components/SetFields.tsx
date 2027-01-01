import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import StopIcon from "@mui/icons-material/StopRounded";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { MAX_SPEED_M_PER_H, MAX_WEIGHT_G, type Exercise, type Settings, type WorkoutSet } from "@shared/schemas";
import type { Draft } from "@/lib/drafts";
import { partAt, type RunMode } from "@/lib/parts";
import { startBarFor } from "@/lib/plates";
import type { Stopwatch } from "@/lib/stopwatch";
import { fromGrams, fromMetres, toGrams, toMetres, WEIGHT_STEP } from "@/lib/units";
import { NumberField } from "./NumberField";
import { TimeField } from "./TimeField";

interface Props {
  exercise: Exercise;
  settings: Settings;
  value: WorkoutSet;
  mode: RunMode;
  stopwatch: Stopwatch;
  isCompact: boolean;
  onChange(part: Draft): void;
}

const TYPICAL_REPS = 8;
const MAX_REPS = 1_000;
const MAX_PLATES = 100;
const MAX_DISTANCE_M = 1_000_000;
const MINUTE_S = 60;
/** Timed holds such as planks change by seconds, runs by minutes. */
const HOLD = { step: 5, first: 30 };
const RUN_TIME = { step: MINUTE_S, first: 20 * MINUTE_S };
const PART_TIME = { step: MINUTE_S, first: MINUTE_S };
const DISTANCE = { step: 0.5, first: 5 };
/** An easy run on a treadmill, in km/h or mph. */
const SPEED = { step: 0.5, first: { km: 8, mi: 5 } };
/** Distance and time share a row, and a time with hours is long. */
const RUN_SIZE = "2.125rem";

/** Exactly the inputs this exercise needs, and no others. */
export function SetFields(props: Props) {
  const { metric } = props.exercise;
  return (
    <Box sx={{ display: "flex", gap: 1 }}>
      {metric === "weight_reps" && <LoadField {...props} />}
      {metric === "reps" && props.value.weightG !== null && <WeightField {...props} caption="Added weight" />}
      {(metric === "weight_reps" || metric === "reps") && <RepsField {...props} />}
      {metric === "duration" && <HoldFields {...props} />}
      {metric === "distance_duration" && (props.mode === "parts" ? <PartFields {...props} /> : <RunFields {...props} />)}
    </Box>
  );
}

/** The weight, or the number of plates when nobody knows what they weigh. */
function LoadField(props: Props) {
  const { value, isCompact, onChange } = props;
  if (value.plates === null) return <WeightField {...props} caption="Weight" />;
  return (
    <NumberField
      label="Plates"
      caption="Plates in total"
      unit={value.plates === 1 ? "plate" : "plates"}
      step={1}
      max={MAX_PLATES}
      value={value.plates || null}
      isCompact={isCompact}
      onChange={(plates) => onChange({ plates: plates ?? 0, weightG: null })}
    />
  );
}

function WeightField({ exercise, settings, value, isCompact, onChange, caption }: Props & { caption: string }) {
  const unit = settings.weightUnit;
  const isAdded = exercise.metric === "reps";
  return (
    <NumberField
      label={`${caption} (${unit})`}
      caption={caption}
      unit={unit}
      decimals
      step={WEIGHT_STEP[unit]}
      first={startBarFor(exercise.equipment, unit) || WEIGHT_STEP[unit] * 2}
      max={fromGrams(MAX_WEIGHT_G, unit)}
      value={value.weightG === null ? null : fromGrams(value.weightG, unit)}
      isCompact={isCompact}
      // An added weight that is emptied stays open. Without one the field would vanish while typing.
      onChange={(v) => onChange({ weightG: v === null ? (isAdded ? 0 : null) : toGrams(v, unit), plates: null })}
    />
  );
}

const RepsField = ({ value, isCompact, onChange }: Props) => (
  <NumberField label="Reps" isLast step={1} first={TYPICAL_REPS} max={MAX_REPS} value={value.reps} isCompact={isCompact} onChange={(reps) => onChange({ reps })} />
);

function HoldFields({ value, stopwatch, isCompact, onChange }: Props) {
  const isRunning = stopwatch.elapsedS !== null;
  const toggle = () => (isRunning ? onChange({ durationS: stopwatch.stop() }) : stopwatch.start());
  return (
    <>
      <TimeField {...HOLD} hasHours={false} value={stopwatch.elapsedS ?? value.durationS} isCompact={isCompact} isReadOnly={isRunning} onChange={(durationS) => onChange({ durationS })} />
      <ButtonBase
        onClick={toggle}
        sx={{
          flex: 1,
          flexDirection: "column",
          gap: 0.5,
          borderRadius: 3,
          fontWeight: 600,
          bgcolor: isRunning ? "text.primary" : "surface.control",
          color: isRunning ? "surface.sheet" : "text.primary",
        }}
      >
        {isRunning ? <StopIcon fontSize="large" /> : <PlayIcon fontSize="large" />}
        {isRunning ? "Stop" : "Start timer"}
      </ButtonBase>
    </>
  );
}

/** A run written down as one: how far and how long. */
function RunFields({ settings, value, isCompact, onChange }: Props) {
  const unit = settings.distanceUnit;
  return (
    <>
      <NumberField
        label={`Distance (${unit})`}
        caption="Distance"
        unit={unit}
        decimals
        {...DISTANCE}
        size={RUN_SIZE}
        max={fromMetres(MAX_DISTANCE_M, unit)}
        value={value.distanceM === null ? null : fromMetres(value.distanceM, unit)}
        isCompact={isCompact}
        onChange={(v) => onChange({ distanceM: v === null ? null : toMetres(v, unit) })}
      />
      <TimeField {...RUN_TIME} hasHours size={RUN_SIZE} value={value.durationS} isCompact={isCompact} onChange={(durationS) => onChange({ durationS })} />
    </>
  );
}

/** One part of a run: the speed that was set, and for how long. The distance follows from them. */
function PartFields({ settings, value, isCompact, onChange }: Props) {
  const unit = settings.distanceUnit;
  const speedUnit = unit === "km" ? "km/h" : "mph";
  return (
    <>
      <NumberField
        label={`Speed (${speedUnit})`}
        caption="Speed"
        unit={speedUnit}
        decimals
        step={SPEED.step}
        first={SPEED.first[unit]}
        size={RUN_SIZE}
        max={fromMetres(MAX_SPEED_M_PER_H, unit)}
        value={value.topSpeedMPerH === null ? null : fromMetres(value.topSpeedMPerH, unit)}
        isCompact={isCompact}
        onChange={(v) => onChange(partAt(v === null ? null : toMetres(v, unit), value.durationS))}
      />
      <TimeField {...PART_TIME} hasHours size={RUN_SIZE} value={value.durationS} isCompact={isCompact} onChange={(durationS) => onChange(partAt(value.topSpeedMPerH, durationS))} />
    </>
  );
}
