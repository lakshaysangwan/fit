import CheckIcon from "@mui/icons-material/CheckRounded";
import Button from "@mui/material/Button";
import { useEffect, useRef } from "react";
import { hasKeyboard } from "@/lib/viewport";

interface Props {
  /** "One more set of Lateral Raise". Left out when nothing was done. */
  moreLabel?: string;
  onMore(): void;
  finishLabel: string;
  onFinish(): void;
  /** What was logged a moment ago. A stray tap in that time does nothing. */
  justLogged: string | null;
}

/** Nothing left to do. The button to finish is where the one to log was, so until a double tap is over it says what was logged. */
export function AllDone({ moreLabel, onMore, finishLabel, onFinish, justLogged }: Props) {
  const finish = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // The field that had the cursor is gone, so a keyboard goes on from here.
    if (hasKeyboard()) finish.current?.focus();
  }, []);
  return (
    <>
      {moreLabel && (
        <Button color="inherit" variant="outlined" onClick={onMore} sx={{ minWidth: 0, py: 1, lineHeight: 1.3, borderColor: "surface.outlineStrong" }}>
          {moreLabel}
        </Button>
      )}
      <Button ref={finish} size="large" variant="contained" startIcon={justLogged ? <CheckIcon /> : undefined} onClick={() => !justLogged && onFinish()}>
        {justLogged ?? finishLabel}
      </Button>
    </>
  );
}
