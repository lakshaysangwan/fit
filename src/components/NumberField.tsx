import Box from "@mui/material/Box";
import { useState, type ChangeEvent, type KeyboardEvent, type MouseEvent } from "react";
import { buzz } from "@/lib/platform";
import { cleanNumber, readNumber } from "@/lib/typing";
import { FieldBox, Steppers, whileEditing } from "./FieldBox";

/** Digits and letters are a little narrower than this, in em, so a number sized by it always fits. */
const DIGIT_EM = 0.6;
/** Room for the sides of the box, and the size of the unit. With large text the number needs the width more than they do. */
const SIDES = "min(1.25rem, 13cqi)";
const UNIT_SIZE = "min(1rem, 11cqi)";
/** Numbers up to this length all get the same size. */
const USUAL_LENGTH = 4;

/** As large as asked, or as large as fits the box when the number is long or the phone is set to large text. */
export const sizeToFit = (size: string, length: number, unit = "") =>
  `min(${size}, calc((100cqi - ${SIDES} - ${unit.length * DIGIT_EM} * ${UNIT_SIZE}) / ${Math.max(length, USUAL_LENGTH) * DIGIT_EM}))`;

/** How wide a number is, in digits set close together. A point takes half of one, and the last bit is room for the cursor. */
const widthOf = (text: string) => `${Math.max([...text].reduce((sum, letter) => sum + (letter === "." ? 0.5 : 0.95), 0), 1) + 0.1}ch`;

const tidy = (value: number) => Math.round(value * 100) / 100;

interface Props {
  /** Read out by screen readers, unit included. */
  label: string;
  /** What is written above the number, when that is shorter than the label. */
  caption?: string;
  unit?: string;
  value: number | null;
  onChange(value: number | null): void;
  step: number;
  /** What the first tap on + gives when nothing is filled in yet. */
  first?: number;
  max: number;
  decimals?: boolean;
  /** Leaves out the − and + buttons, when there is no room. */
  isCompact?: boolean;
  size?: string;
  /** The last field of a form. The phone's keyboard shows "done" there instead of "next". */
  isLast?: boolean;
}

/** What a number field does, whatever it looks like. */
function useNumber({ value, onChange, step, first = step, max, decimals = false, isLast = false }: Props) {
  const [typing, setTyping] = useState<string | null>(null);
  const clamp = (next: number) => Math.min(max, Math.max(0, tidy(next)));
  const nudge = (direction: -1 | 1) => {
    buzz();
    setTyping(null);
    onChange(value === null ? (direction > 0 ? first : 0) : clamp(value + direction * step));
  };
  const input = {
    type: "text",
    inputMode: decimals ? ("decimal" as const) : ("numeric" as const),
    autoComplete: "off",
    enterKeyHint: isLast ? ("done" as const) : ("next" as const),
    value: typing ?? value ?? "",
    onChange: ({ target }: ChangeEvent<HTMLInputElement>) => {
      const clean = cleanNumber(target.value, decimals);
      setTyping(clean);
      const next = readNumber(clean);
      onChange(next === null ? null : clamp(next));
    },
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      nudge(event.key === "ArrowUp" ? 1 : -1);
    },
    onBlur: () => setTyping(null),
    ...selectOnTap,
  };
  return { input, nudge, text: String(input.value) };
}

/**
 * Whoever taps a number wants another one, so typing replaces it. Also when the field has the cursor already. Without
 * `onMouseUp` the browser would put the cursor inside a number that was selected, and typing would add digits to it.
 */
export const selectOnTap = {
  onFocus: ({ target }: { target: HTMLInputElement }) => target.select(),
  onMouseUp: (event: MouseEvent) => event.preventDefault(),
  onClick: ({ currentTarget }: { currentTarget: HTMLInputElement }) => currentTarget.select(),
};

export const bareInput = {
  p: 0,
  border: 0,
  outline: 0,
  bgcolor: "transparent",
  color: "text.primary",
  font: "inherit",
  letterSpacing: "inherit",
  textAlign: "center",
  "&::placeholder": { color: "text.secondary", opacity: 1 },
  // The box around it shows where typing goes, and that the next digit replaces the number.
  caretColor: "transparent",
  "&::selection": { bgcolor: "transparent", color: "inherit" },
};

/** A big number to tap and type, with − and + under it. */
export function NumberField(props: Props) {
  const { label, caption = label, unit, step, isCompact = false, size = "2.75rem" } = props;
  const { input, nudge, text } = useNumber(props);
  return (
    <FieldBox caption={caption} steppers={!isCompact && <Steppers label={label.toLowerCase()} step={String(step)} onStep={nudge} />}>
      <Box component="label" sx={{ display: "flex", alignItems: "baseline", justifyContent: "center", gap: 0.5, height: "3.25rem", lineHeight: "3.25rem", cursor: "text" }}>
        <Box
          component="input"
          aria-label={label}
          placeholder="–"
          {...input}
          sx={{ ...bareInput, width: widthOf(text), height: "3.25rem", fontSize: sizeToFit(size, text.length, unit), fontWeight: 700, letterSpacing: "-0.03em" }}
        />
        {unit && (
          <Box component="span" aria-hidden sx={{ fontSize: UNIT_SIZE, fontWeight: 500, color: "text.secondary" }}>
            {unit}
          </Box>
        )}
      </Box>
    </FieldBox>
  );
}

/** A number on one line with its label, for something that is not always filled in. */
export function InlineNumber(props: Props) {
  const { label, unit } = props;
  const { input, text } = useNumber(props);
  return (
    <Box
      component="label"
      sx={{
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 0.5,
        minWidth: 112,
        height: "3rem",
        px: 1.5,
        borderRadius: 3,
        border: 1,
        borderColor: "surface.outlineStrong",
        cursor: "text",
        ...whileEditing,
      }}
    >
      <Box component="input" aria-label={label} placeholder="–" {...input} sx={{ ...bareInput, width: widthOf(text), height: "100%", fontSize: "1.375rem", fontWeight: 700 }} />
      <Box component="span" aria-hidden sx={{ color: "text.secondary" }}>
        {unit}
      </Box>
    </Box>
  );
}
