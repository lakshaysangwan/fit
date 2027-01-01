import Box from "@mui/material/Box";
import { Fragment, useState } from "react";
import { buzz } from "@/lib/platform";
import { cleanNumber, readTime, SECONDS_IN, timeTexts, type TimeTexts, type TimeUnit } from "@/lib/typing";
import { FieldBox, Steppers } from "./FieldBox";
import { bareInput, selectOnTap, sizeToFit } from "./NumberField";

/** Two days, which is what the server accepts. */
const MAX_S = 172_800;
const NAMES: Record<TimeUnit, string> = { hours: "Hours", minutes: "Minutes", seconds: "Seconds" };
/** About as wide as "0:28:00" and "1:30", in digits. */
const LENGTH = { withHours: 6.2, withoutHours: 4 };

interface Props {
  value: number | null;
  onChange(value: number | null): void;
  /** Runs can take hours. Planks do not. */
  hasHours: boolean;
  /** In seconds. */
  step: number;
  first: number;
  isCompact: boolean;
  /** While a stopwatch fills it in. */
  isReadOnly?: boolean;
  size?: string;
}

/** One time, in the boxes people know from a clock. 75 seconds or 185 minutes may be typed as they are, and roll over afterwards. */
export function TimeField({ value, onChange, hasHours, step, first, isCompact, isReadOnly = false, size = "2.75rem" }: Props) {
  const [typing, setTyping] = useState<TimeTexts | null>(null);
  const texts = typing ?? timeTexts(value, hasHours);
  const units: TimeUnit[] = hasHours ? ["hours", "minutes", "seconds"] : ["minutes", "seconds"];
  const clamp = (seconds: number) => Math.min(MAX_S, Math.max(0, seconds));

  const type = (unit: TimeUnit, text: string) => {
    const next = { ...texts, [unit]: cleanNumber(text, false) };
    setTyping(next);
    const seconds = readTime(next);
    onChange(seconds === null ? null : clamp(seconds));
  };
  const nudge = (direction: -1 | 1) => {
    buzz();
    setTyping(null);
    onChange(value === null ? (direction > 0 ? first : 0) : clamp(value + direction * step));
  };
  const stepText = step < SECONDS_IN.minutes ? `${step} seconds` : `${step / SECONDS_IN.minutes} min`;

  return (
    <FieldBox caption={hasHours ? "Time (h:mm:ss)" : "Time (m:ss)"} steppers={!isCompact && <Steppers label="time" step={stepText} isDisabled={isReadOnly} onStep={nudge} />}>
      <Box
        role="group"
        aria-label="Time"
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "3.25rem",
          fontWeight: 700,
          letterSpacing: "-0.03em",
          color: value === null ? "text.secondary" : "text.primary",
          fontSize: sizeToFit(size, hasHours ? LENGTH.withHours : LENGTH.withoutHours),
        }}
      >
        {units.map((unit, i) => (
          <Fragment key={unit}>
            {i > 0 && <span aria-hidden>:</span>}
            <Box
              component="input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint={unit === "seconds" ? "done" : "next"}
              name={unit}
              aria-label={NAMES[unit]}
              readOnly={isReadOnly}
              placeholder={i === 0 ? "0" : "00"}
              value={texts[unit]}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) => type(unit, event.target.value)}
              onBlur={() => setTyping(null)}
              onKeyDown={(event: React.KeyboardEvent) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                event.preventDefault();
                nudge(event.key === "ArrowUp" ? 1 : -1);
              }}
              {...selectOnTap}
              sx={{ ...bareInput, width: `${Math.max(texts[unit].length, i === 0 ? 1 : 2) + 0.15}ch`, height: "100%", borderRadius: 1, "&:focus:not(:read-only)": { bgcolor: "primary.main", color: "primary.contrastText", "&::placeholder": { color: "inherit" } } }}
            />
          </Fragment>
        ))}
      </Box>
    </FieldBox>
  );
}
