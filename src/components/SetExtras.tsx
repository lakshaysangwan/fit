import AddIcon from "@mui/icons-material/AddRounded";
import RemoveIcon from "@mui/icons-material/RemoveRounded";
import BarbellIcon from "@mui/icons-material/FitnessCenterRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { MAX_SPEED_M_PER_H, type Exercise, type Settings, type WorkoutSet } from "@shared/schemas";
import type { Draft } from "@/lib/drafts";
import { useSheet } from "@/lib/hooks";
import { formatAverage, type RunMode } from "@/lib/parts";
import { barFor, hasPlates, NO_BAR, plateSizes, sideInWords, splitInWords, startBarFor } from "@/lib/plates";
import { formatDistance, fromMetres, toMetres } from "@/lib/units";
import { TOUCH_TARGET } from "@/theme";
import { InlineNumber } from "./NumberField";
import { PlateSheet } from "./PlateSheet";

interface Props {
  exercise: Exercise;
  settings: Settings;
  value: WorkoutSet;
  mode: RunMode;
  /** Leaves out all but what numbers are typed in. That has to stay: a field that goes away takes the phone's keyboard with it. */
  isBare: boolean;
  onChange(part: Draft): void;
  /** Left out when there is no run to end. */
  onEndRun?(): void;
}

/** The barbell is drawn closer to the edge of its icon than + and −, so this lines it up with the fields above. */
const BARBELL_INSET = "2px";

/** One line under the fields for what is not needed every time. */
export function SetExtras(props: Props) {
  const { metric, equipment } = props.exercise;
  if (metric === "weight_reps") return hasPlates(equipment) ? <Plates {...props} /> : null;
  if (metric === "distance_duration" && props.mode === "whole") return <RunExtras {...props} />;
  if (metric === "duration" || props.isBare) return null;
  return metric === "reps" ? <AddedWeight {...props} /> : <PartExtras {...props} />;
}

const Row = ({ children, ref }: { children: ReactNode; ref?: React.Ref<HTMLDivElement> }) => <Box ref={ref} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, minHeight: TOUCH_TARGET }}>{children}</Box>;

/** Neutral, because green is kept for the button that logs. */
function QuietButton({ icon, children, onClick }: { icon?: ReactNode; children: ReactNode; onClick(): void }) {
  return (
    <Button color="inherit" startIcon={icon} onClick={onClick} sx={{ flexShrink: 0, px: 1.5, mx: -1.5 }}>
      {children}
    </Button>
  );
}

function Plates({ exercise: { equipment }, settings, value, isBare, onChange }: Props) {
  const { weightUnit } = settings;
  const sheet = useSheet("plates");
  const startBar = startBarFor(equipment, weightUnit);
  const side = startBar === NO_BAR || !value.weightG ? null : sideInWords(value.weightG, barFor(value.weightG, weightUnit, startBar), weightUnit, plateSizes(settings, weightUnit));
  return (
    <>
      {!isBare && (
        <Row>
          <QuietButton icon={<BarbellIcon sx={{ ml: BARBELL_INSET }} />} onClick={sheet.show}>
            Plates
          </QuietButton>
          <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
            {value.plates === null ? side && `${side} on each side` : (splitInWords(value.plates, startBar !== NO_BAR) ?? "On all sides together")}
          </Typography>
        </Row>
      )}
      <PlateSheet open={sheet.open} onClose={sheet.hide} value={value} settings={settings} equipment={equipment} onChange={onChange} />
    </>
  );
}

function AddedWeight({ value, onChange }: Props) {
  const isOpen = value.weightG !== null;
  return (
    <Row>
      <QuietButton icon={isOpen ? <RemoveIcon /> : <AddIcon />} onClick={() => onChange({ weightG: isOpen ? null : 0 })}>
        {isOpen ? "No added weight" : "Add weight"}
      </QuietButton>
    </Row>
  );
}

function RunExtras({ settings: { distanceUnit }, value, isBare, onChange }: Props) {
  const isOpen = value.topSpeedMPerH !== null;
  const row = useRef<HTMLDivElement>(null);
  const reveal = useRef(false);
  useLayoutEffect(() => {
    if (!isOpen || !reveal.current) return;
    reveal.current = false;
    row.current?.scrollIntoView({ block: "nearest" });
  }, [isOpen]);
  return (
    <>
      {!isBare && (
        <Row>
          <Average text={formatAverage(value, distanceUnit)} />
          {!isOpen && (
            <QuietButton icon={<AddIcon />} onClick={() => {
              reveal.current = true;
              onChange({ topSpeedMPerH: 0 });
            }}>
              Top speed
            </QuietButton>
          )}
        </Row>
      )}
      {isOpen && (
        <Row ref={row}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 600 }}>Top speed</Typography>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              The fastest your treadmill or watch showed
            </Typography>
          </Box>
          <InlineNumber
            label="Top speed"
            unit={distanceUnit === "km" ? "km/h" : "mph"}
            decimals
            step={0.5}
            max={fromMetres(MAX_SPEED_M_PER_H, distanceUnit)}
            value={value.topSpeedMPerH ? fromMetres(value.topSpeedMPerH, distanceUnit) : null}
            onChange={(v) => onChange({ topSpeedMPerH: v === null ? 0 : toMetres(v, distanceUnit) })}
          />
        </Row>
      )}
    </>
  );
}

function Average({ text }: { text: string | null }) {
  if (!text) return <Typography sx={{ color: "text.secondary" }}>Fill in both to see your pace</Typography>;
  return <Typography sx={{ fontWeight: 600 }}>{text}</Typography>;
}

function PartExtras({ settings: { distanceUnit }, value, onEndRun }: Props) {
  return (
    <Row>
      <Typography sx={value.distanceM ? { fontWeight: 600 } : { color: "text.secondary" }}>
        {value.distanceM ? formatDistance(value.distanceM, distanceUnit) : "The app works out the distance"}
      </Typography>
      {onEndRun && <QuietButton onClick={onEndRun}>No more parts</QuietButton>}
    </Row>
  );
}
