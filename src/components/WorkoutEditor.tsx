import Box from "@mui/material/Box";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useState, type ReactNode } from "react";
import type { Workout } from "@shared/schemas";
import type { Saved } from "@/lib/training";
import { hasKeyboard, SIDE_BY_SIDE, useVisibleArea } from "@/lib/viewport";
import { useWorkoutLog } from "@/lib/workoutLog";
import { ExerciseList } from "./ExerciseList";
import { LogArea } from "./LogArea";

const MAX_WIDTH = 1120;

interface Props {
  workout: Saved<Workout>;
  header: ReactNode;
  /** The main button once every set is done. */
  finishLabel: string;
  onFinish(): void;
}

/**
 * The workout screen. On a phone the log panel sits at the bottom, under the thumb; on a wide screen it stands beside
 * the list. Works for the workout in progress and for correcting an old one, which has no rest and nothing to finish.
 */
export function WorkoutEditor({ workout, header, finishLabel, onFinish }: Props) {
  const log = useWorkoutLog(workout);
  const { aboveKeyboard, space } = useVisibleArea();
  const isSideBySide = useMediaQuery(SIDE_BY_SIDE);
  const isBare = space === "tiny" && !isSideBySide;
  const [focusCount, setFocusCount] = useState(() => (hasKeyboard() ? 1 : 0));
  /** Only where that does not open a phone's keyboard. */
  const focusFields = () => hasKeyboard() && setFocusCount((count) => count + 1);

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: aboveKeyboard ? `calc(${aboveKeyboard}px - env(safe-area-inset-top))` : "100%",
      }}
    >
      {!isBare && header}
      <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", width: "100%", maxWidth: MAX_WIDTH, mx: "auto", [SIDE_BY_SIDE]: { flexDirection: "row" } }}>
        <ExerciseList log={log} onSelect={focusFields} />
        {log.shown.entries.length > 0 && (
          <LogArea log={log} isCompact={space !== "full"} isBare={isBare} focusCount={focusCount} onLogged={focusFields} finishLabel={finishLabel} onFinish={onFinish} />
        )}
      </Box>
    </Box>
  );
}
