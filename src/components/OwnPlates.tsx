import CheckIcon from "@mui/icons-material/CheckRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import Typography from "@mui/material/Typography";
import { useState, type FormEvent } from "react";
import { MAX_PLATE_SIZE, SETTINGS_ID } from "@shared/schemas";
import { MAX_PLATE_SIZES, MIN_PLATE_SIZE, PLATE_SIZES, plateSizes, readPlateSize, switchPlate } from "@/lib/plates";
import { useStore } from "@/lib/store";
import { cleanNumber, readNumber } from "@/lib/typing";
import type { WeightUnit } from "@/lib/units";
import { Announcement } from "./Announcement";
import { BottomSheet } from "./BottomSheet";

/** A phone keeps the last button that was tapped in its hover state, which would make that one look different from the others that are off. */
const OFF = { bgcolor: "surface.control" };

/** Which plates there are in this person's gym. */
export function OwnPlates({ open, onClose, unit }: { open: boolean; onClose(): void; unit: WeightUnit }) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Your plates">
      <Sizes unit={unit} />
    </BottomSheet>
  );
}

function Sizes({ unit }: { unit: WeightUnit }) {
  const { settings, change } = useStore();
  const on = plateSizes(settings, unit);
  // One that is switched off stays in sight until the sheet closes, in case that was a slip.
  const [seen, setSeen] = useState(on);
  const [news, setNews] = useState("");
  const sizes = [...new Set([...PLATE_SIZES[unit], ...seen, ...on])].toSorted((a, b) => b - a);
  const isFull = on.length >= MAX_PLATE_SIZES;
  const turn = (size: number, isOn: boolean) => void change("settings", SETTINGS_ID, (current) => switchPlate(current ?? settings, unit, size, isOn));
  const add = (size: number) => {
    setSeen([...seen, size]);
    setNews(`${size.toLocaleString()} ${unit} added`);
    turn(size, true);
  };
  return (
    <>
      <Typography sx={{ color: "text.secondary" }}>The app only uses the plates that are on.</Typography>
      <Announcement>{news}</Announcement>
      <Box role="group" aria-label="Plate sizes" sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(6rem, 1fr))", gap: 1 }}>
        {sizes.map((size) => {
          const isOn = on.includes(size);
          const isStuck = isOn ? on.length === 1 : isFull;
          return (
            <ToggleButton key={size} value={size} selected={isOn} disabled={isStuck} onChange={() => turn(size, !isOn)} sx={{ gap: 0.5, whiteSpace: "nowrap", "&:hover:not(.Mui-selected)": OFF }}>
              {isOn && <CheckIcon fontSize="small" />}
              {size.toLocaleString()} {unit}
            </ToggleButton>
          );
        })}
      </Box>
      <AddSize unit={unit} isFull={isFull} onAdd={add} />
    </>
  );
}

function AddSize({ unit, isFull, onAdd }: { unit: WeightUnit; isFull: boolean; onAdd(size: number): void }) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const size = readPlateSize(readNumber(text));
    if (isFull) return setProblem(`${MAX_PLATE_SIZES} sizes are the most there can be. Switch one off first.`);
    if (size === null) return setProblem(`Enter a size from ${MIN_PLATE_SIZE} to ${MAX_PLATE_SIZE} ${unit}`);
    onAdd(size);
    setText("");
  };
  return (
    <Box component="form" noValidate onSubmit={submit} sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
      <TextField
        label={`Another size (${unit})`}
        value={text}
        onChange={(event) => {
          setText(cleanNumber(event.target.value, true));
          setProblem(null);
        }}
        error={problem !== null}
        helperText={problem}
        sx={{ flex: 1, minWidth: 0 }}
        slotProps={{ htmlInput: { inputMode: "decimal", enterKeyHint: "done", autoComplete: "off" } }}
      />
      <Button type="submit" size="large" variant="contained" color="tonal">
        Add
      </Button>
    </Box>
  );
}
