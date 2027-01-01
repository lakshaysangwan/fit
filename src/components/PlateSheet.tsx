import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import type { Settings, WorkoutSet } from "@shared/schemas";
import type { Draft } from "@/lib/drafts";
import { countInWords, NO_BAR, plateSizes, startBarFor } from "@/lib/plates";
import { BottomSheet } from "./BottomSheet";
import { NumberField } from "./NumberField";
import { PlatePicker } from "./PlatePicker";

const MAX_PLATES = 100;

interface Props {
  open: boolean;
  onClose(): void;
  value: WorkoutSet;
  settings: Settings;
  equipment: string;
  onChange(part: Draft): void;
}

/** Two ways to log a weight by looking at the plates. */
export function PlateSheet({ open, onClose, ...content }: Props) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Plates">
      <PlateChoice {...content} />
    </BottomSheet>
  );
}

function PlateChoice({ value, settings, equipment, onChange }: Omit<Props, "open" | "onClose">) {
  // Looking at the other choice and coming back keeps what was there.
  const [before, setBefore] = useState({ weightG: value.weightG, plates: value.plates ?? 0 });
  const isCounting = value.plates !== null;
  const unit = settings.weightUnit;
  const startBar = startBarFor(equipment, unit);
  const choose = (next: "count" | "weight" | null) => {
    if (next === null) return;
    setBefore({ weightG: value.weightG ?? before.weightG, plates: value.plates ?? before.plates });
    onChange(next === "count" ? { plates: before.plates, weightG: null } : { plates: null, weightG: before.weightG });
  };
  return (
    <>
      <ToggleButtonGroup exclusive fullWidth aria-label="What to log" value={isCounting ? "count" : "weight"} onChange={(_, next: "count" | "weight" | null) => choose(next)}>
        <ToggleButton value="weight">Work out the weight</ToggleButton>
        <ToggleButton value="count">Weight unknown</ToggleButton>
      </ToggleButtonGroup>
      {isCounting ? (
        <>
          <Typography sx={{ color: "text.secondary" }}>For plates whose numbers are worn off. Count every plate you put on, and the app keeps track of that.</Typography>
          <NumberField
            label="Plates"
            caption="Plates in total"
            unit={value.plates === 1 ? "plate" : "plates"}
            step={1}
            max={MAX_PLATES}
            isLast
            value={value.plates || null}
            onChange={(plates) => onChange({ plates: plates ?? 0, weightG: null })}
          />
          <Typography role="status" sx={{ textAlign: "center", fontWeight: 600 }}>
            {countInWords(value.plates ?? 0, startBar !== NO_BAR)}
          </Typography>
        </>
      ) : (
        <PlatePicker weightG={value.weightG} unit={unit} sizes={plateSizes(settings, unit)} startBar={startBar} onChange={(weightG) => onChange({ weightG, plates: null })} />
      )}
    </>
  );
}
