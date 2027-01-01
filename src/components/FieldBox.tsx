import AddIcon from "@mui/icons-material/AddRounded";
import RemoveIcon from "@mui/icons-material/RemoveRounded";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import type { Theme } from "@mui/material/styles";
import { useEffect, useEffectEvent, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { TOUCH_TARGET } from "@/theme";

/** How long to press before − and + repeat, and how quickly they do. */
const HOLD_MS = 400;
const REPEAT_MS = 100;

/** Props for a button that acts once when tapped, and over and over while it is held down. */
function useHold(act: () => void) {
  const [isHeld, setHeld] = useState(false);
  const hasRepeated = useRef(false);
  const repeat = useEffectEvent(() => {
    hasRepeated.current = true;
    act();
  });
  useEffect(() => {
    if (!isHeld) return;
    const again = () => {
      repeat();
      timer = window.setTimeout(again, REPEAT_MS);
    };
    let timer = window.setTimeout(again, HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [isHeld]);
  const release = () => setHeld(false);
  return {
    onPointerDown: ({ button }: PointerEvent) => {
      hasRepeated.current = false;
      setHeld(button === 0);
    },
    onPointerUp: release,
    onPointerLeave: release,
    onPointerCancel: release,
    // A long press would open a menu on Android.
    onContextMenu: (event: MouseEvent) => event.preventDefault(),
    onClick: ({ detail }: MouseEvent) => {
      // Letting go after holding is also a click. One from a keyboard has no count.
      if (detail === 0 || !hasRepeated.current) act();
    },
  };
}

interface StepperProps {
  /** What changes, such as "weight (kg)". */
  label: string;
  /** How much, such as "2.5". */
  step: string;
  isDisabled?: boolean;
  onStep(direction: -1 | 1): void;
}

/** − and + under a number, easy to hit mid-set. */
export function Steppers({ label, step, isDisabled = false, onStep }: StepperProps) {
  return (
    <Box sx={{ display: "flex", gap: "2px" }}>
      <StepButton name={`Lower ${label} by ${step}`} icon={<RemoveIcon />} isDisabled={isDisabled} onStep={() => onStep(-1)} />
      <StepButton name={`Raise ${label} by ${step}`} icon={<AddIcon />} isDisabled={isDisabled} onStep={() => onStep(1)} />
    </Box>
  );
}

function StepButton({ name, icon, isDisabled, onStep }: { name: string; icon: ReactNode; isDisabled: boolean; onStep(): void }) {
  return (
    <ButtonBase
      aria-label={name}
      disabled={isDisabled}
      {...useHold(onStep)}
      sx={{
        flex: 1,
        height: TOUCH_TARGET,
        bgcolor: "surface.control",
        color: "text.primary",
        // Quick taps are not a zoom gesture, and holding is not selecting text.
        touchAction: "manipulation",
        userSelect: "none",
        WebkitTouchCallout: "none",
        "@media (hover: hover)": { "&:hover": { bgcolor: "divider" } },
        "&:active": { bgcolor: "divider" },
        "&.Mui-focusVisible": { outlineOffset: -3 },
        "&.Mui-disabled": { color: "text.disabled" },
      }}
    >
      {icon}
    </ButtonBase>
  );
}

/**
 * The box being typed in is filled and has a thick edge, which can be seen from further away than a blinking cursor. Only
 * the number counts: pressing − or + edits nothing. An outline takes no room, lies over the buttons, and stays when the
 * system sets its own colours.
 */
export const whileEditing = {
  "&:has(input:focus:not(:read-only))": { bgcolor: "tonal.main", borderColor: "primary.main", outline: "3px solid", outlineColor: (theme: Theme) => theme.vars!.palette.primary.main, outlineOffset: "-2px" },
} as const;

/** The frame around one thing to fill in: what it is, the number, and the buttons under it. */
export function FieldBox({ caption, children, steppers }: { caption: ReactNode; children: ReactNode; steppers: ReactNode }) {
  return (
    <Box
      sx={{
        flex: 1,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        containerType: "inline-size",
        borderRadius: 3,
        overflow: "hidden",
        bgcolor: "background.paper",
        border: 1,
        borderColor: "surface.outlineStrong",
        ...whileEditing,
      }}
    >
      {/* Takes what is left, so that numbers side by side stay level when one caption needs two lines. */}
      <Box sx={{ flex: 1, pt: 0.75, textAlign: "center", fontSize: "0.8125rem", lineHeight: 1.4, color: "text.secondary" }}>{caption}</Box>
      {children}
      {steppers}
    </Box>
  );
}
