import AddIcon from "@mui/icons-material/AddRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useId, useRef, useState, type RefObject } from "react";
import { MAX_WEIGHT_G } from "@shared/schemas";
import { useSheet } from "@/lib/hooks";
import { barFor, BARS, NO_BAR, PLATE_SIZES, platesFor, sideWeight, totalGrams, type Loading } from "@/lib/plates";
import { buzz } from "@/lib/platform";
import { BAR_WEIGHT, formatWeight, type WeightUnit } from "@/lib/units";
import { TOUCH_TARGET } from "@/theme";
import { Figure } from "./Figure";
import { OwnPlates } from "./OwnPlates";

interface Props {
  weightG: number | null;
  unit: WeightUnit;
  /** The plates to choose from, heaviest first. */
  sizes: readonly number[];
  onChange(weightG: number): void;
  /** The bar to start with. Pass NO_BAR for machines that plates are hung on. */
  startBar?: number;
}

/** Painted plates look the same in light and dark mode, so these do not come from the theme. */
const RED = { fill: "#C62828", ink: "#FFFFFF" };
const BLUE = { fill: "#1565C0", ink: "#FFFFFF" };
const YELLOW = { fill: "#FBC02D", ink: "#1B1B1B" };
const GREEN = { fill: "#2E7D32", ink: "#FFFFFF" };
const WHITE = { fill: "#F5F5F5", ink: "#1B1B1B" };
const GREY = { fill: "#BDBDBD", ink: "#1B1B1B" };
/** Competition colours. Pound plates follow the kg plate they are closest to. */
const PAINT: Record<WeightUnit, Record<number, typeof RED>> = {
  kg: { 25: RED, 20: BLUE, 15: YELLOW, 10: GREEN, 5: WHITE },
  lb: { 45: BLUE, 35: YELLOW, 25: GREEN, 10: WHITE },
};

/** Across, in pixels. The smallest plates are drawn larger than life, to stay readable and easy to hit. */
const LOADED_HEIGHT = { min: TOUCH_TARGET, max: 112 };
const LOADED_HEIGHT_SHORT = { min: TOUCH_TARGET, max: 72 };
const DISC_SIZE = { min: 38, max: 56 };
/** On a small phone the bar is drawn smaller, so that everything fits without scrolling. */
const SHORT = "(max-height: 720px)";
/** Wide enough for "1.25", and narrow enough for a heavy squat to fit across a small phone. */
const LOADED_WIDTH = 32;
/** Plates slide along this, so it shows wherever there is room between them. */
const SLEEVE = { height: 18, bgcolor: "text.secondary" };
/** The usual sizes and the button to change them fill two rows, at 48 px or more for each. */
const DISCS_IN_ROW = 5;

const digits = (value: number) => value.toLocaleString();

const countOf = ({ perSide }: Loading, size: number) => perSide.filter((plate) => plate === size).length;

const isTooHeavy = (loading: Loading, unit: WeightUnit) => totalGrams(loading, unit) > MAX_WEIGHT_G;

/** Larger plates are drawn larger, between the two sizes given. Nothing is drawn larger than the largest usual one. */
function scaled(size: number, unit: WeightUnit, { min, max }: typeof DISC_SIZE): number {
  return Math.round(min + (max - min) * Math.min(size / PLATE_SIZES[unit][0]!, 1));
}

function painted(size: number, unit: WeightUnit) {
  const { fill, ink } = PAINT[unit][size] ?? GREY;
  return { display: "grid", placeItems: "center", bgcolor: fill, color: ink, border: "2px solid", borderColor: "text.secondary", font: "inherit", fontWeight: 700 };
}

/** What to draw: the plates tapped here while they still add up to the weight, otherwise plates worked out from it. */
function loadingFor({ weightG, unit, sizes, startBar = BAR_WEIGHT[unit] }: Props, tapped: Loading | null): Loading & { leftoverG: number } {
  if (weightG === null) return { bar: startBar, perSide: [], leftoverG: 0 };
  const isStillThere = tapped?.perSide.every((size) => sizes.includes(size));
  if (tapped && isStillThere && totalGrams(tapped, unit) === weightG) return { ...tapped, leftoverG: 0 };
  const bar = barFor(weightG, unit, tapped?.bar ?? startBar);
  return { bar, ...platesFor(weightG, bar, unit, sizes) };
}

/** "20 kg bar + 2 × 30 kg" */
function inWords({ bar, perSide }: Loading, unit: WeightUnit): string {
  const barText = bar === NO_BAR ? "No bar" : `${digits(bar)} ${unit} bar`;
  return perSide.length ? `${barText} + 2 × ${digits(sideWeight(perSide))} ${unit}` : `${barText}, no plates`;
}

/** Works out a weight from the plates on the bar, and shows which plates make a weight. */
export function PlatePicker(props: Props) {
  const { weightG, unit, sizes, onChange } = props;
  const side = useRef<HTMLDivElement>(null);
  const [tapped, setTapped] = useState<Loading | null>(null);
  const { leftoverG, ...loading } = loadingFor(props, tapped);
  const load = (next: Loading) => {
    buzz();
    setTapped(next);
    onChange(totalGrams(next, unit));
  };
  /** The button just pressed is about to go away. Without this, keyboard and screen reader users would be sent back to the top. */
  const keepPlace = () => side.current?.focus();
  const takeOff = (size: number) => {
    load({ ...loading, perSide: loading.perSide.toSpliced(loading.perSide.indexOf(size), 1) });
    if (countOf(loading, size) === 1) keepPlace();
  };
  const clear = () => {
    load({ ...loading, perSide: [] });
    keepPlace();
  };
  return (
    <Box sx={{ width: "100%", containerType: "inline-size", display: "grid", gap: 1.5 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Box role="status" sx={{ flex: 1, minWidth: 0 }}>
          <Figure size="numeralL" value={weightG === null ? `– ${unit}` : formatWeight(weightG, unit)} />
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {weightG === null ? "Pick a bar or a plate." : inWords(loading, unit)}
          </Typography>
          {weightG !== null && leftoverG > 0 && <Typography variant="body2">These plates only make {formatWeight(weightG - leftoverG, unit)}.</Typography>}
        </Box>
        <Button aria-label="Clear all plates" onClick={clear} disabled={loading.perSide.length === 0} sx={{ flexShrink: 0, mr: -1.5 }}>
          Clear
        </Button>
      </Box>
      <LoadedSide side={side} loading={loading} unit={unit} onTakeOff={takeOff} />
      <PlateDiscs loading={loading} unit={unit} sizes={sizes} onLoad={load} />
      <BarChoice loading={loading} unit={unit} isChosen={weightG !== null} onLoad={load} />
    </Box>
  );
}

interface LoadedProps {
  side: RefObject<HTMLDivElement | null>;
  loading: Loading;
  unit: WeightUnit;
  onTakeOff(size: number): void;
}

/** One end of the bar, seen from the front. Tapping a plate takes it off. */
function LoadedSide({ side, loading, unit, onTakeOff }: LoadedProps) {
  const heights = useMediaQuery(SHORT) ? LOADED_HEIGHT_SHORT : LOADED_HEIGHT;
  return (
    <Box
      ref={side}
      role="group"
      aria-label={`Plates on each side: ${loading.perSide.map(digits).join(", ") || "none"}`}
      tabIndex={-1}
      sx={{
        display: "flex",
        alignItems: "center",
        height: heights.max + 16,
        overflowX: "auto",
        borderRadius: 4,
        bgcolor: "background.default",
        "& > *": { flexShrink: 0 },
        "&:focus-visible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: -3 },
      }}
    >
      {loading.bar !== NO_BAR && <Box sx={{ width: 16, height: 10, bgcolor: "text.secondary" }} />}
      <Box sx={{ width: 10, height: 36, borderRadius: 0.5, bgcolor: "text.secondary" }} />
      {[...new Set(loading.perSide)].map((size) => (
        <LoadedPlates key={size} size={size} count={countOf(loading, size)} unit={unit} height={scaled(size, unit, heights)} onTakeOff={() => onTakeOff(size)} />
      ))}
      <Box sx={{ ...SLEEVE, flexGrow: 1, minWidth: 24, borderRadius: "0 4px 4px 0" }} />
    </Box>
  );
}

interface PlatesProps {
  size: number;
  count: number;
  unit: WeightUnit;
  height: number;
  onTakeOff(): void;
}

function LoadedPlates({ size, count, unit, height, onTakeOff }: PlatesProps) {
  return (
    <ButtonBase
      aria-label={`Take ${digits(size)} ${unit} off each side (${count} on)`}
      onClick={onTakeOff}
      sx={{ justifyContent: "flex-start", minWidth: TOUCH_TARGET, height, borderRadius: 1.5, "&::before": { ...SLEEVE, content: '""', position: "absolute", width: "100%" } }}
    >
      {Array.from({ length: count }, (_, i) => (
        <Box key={i} component="span" sx={{ ...painted(size, unit), position: "relative", width: LOADED_WIDTH, height: "100%", borderRadius: 1.5, fontSize: "0.8125rem" }}>
          {digits(size)}
        </Box>
      ))}
    </ButtonBase>
  );
}

interface ChoiceProps {
  loading: Loading;
  unit: WeightUnit;
  onLoad(next: Loading): void;
}

function PlateDiscs({ loading, unit, sizes, onLoad }: ChoiceProps & { sizes: readonly number[] }) {
  const label = useId();
  const ownPlates = useSheet("your-plates");
  const withPlate = (size: number): Loading => ({ ...loading, perSide: [...loading.perSide, size].toSorted((a, b) => b - a) });
  return (
    <Box role="group" aria-labelledby={label}>
      <Typography id={label} variant="body2" sx={{ mb: 0.5, color: "text.secondary" }}>
        Tap a plate to add one to each side ({unit})
      </Typography>
      <Box sx={{ display: "grid", columnGap: 0.5, gridTemplateColumns: `repeat(${DISCS_IN_ROW}, minmax(0, 1fr))` }}>
        {sizes.map((size) => (
          <ButtonBase
            key={size}
            aria-label={`Add ${digits(size)} ${unit} to each side`}
            disabled={isTooHeavy(withPlate(size), unit)}
            onClick={() => onLoad(withPlate(size))}
            sx={discButton}
          >
            <Box component="span" sx={{ ...painted(size, unit), width: scaled(size, unit, DISC_SIZE), height: scaled(size, unit, DISC_SIZE), borderRadius: "50%", fontSize: "0.9375rem" }}>
              {digits(size)}
            </Box>
          </ButtonBase>
        ))}
        <ButtonBase aria-label="Change plate sizes" aria-haspopup="dialog" onClick={ownPlates.show} sx={discButton}>
          <Box component="span" sx={{ display: "grid", placeItems: "center", width: TOUCH_TARGET, height: TOUCH_TARGET, borderRadius: "50%", bgcolor: "surface.control" }}>
            <AddIcon />
          </Box>
        </ButtonBase>
      </Box>
      <OwnPlates open={ownPlates.open} onClose={ownPlates.hide} unit={unit} />
    </Box>
  );
}

const discButton = { height: DISC_SIZE.max + 4, borderRadius: 4, "&:active": { bgcolor: "action.selected" }, "&.Mui-disabled": { opacity: 0.4 } };

function BarChoice({ loading, unit, isChosen, onLoad }: ChoiceProps & { isChosen: boolean }) {
  const label = useId();
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
      <Typography id={label} variant="body2" sx={{ color: "text.secondary" }}>
        Bar
      </Typography>
      <ToggleButtonGroup exclusive fullWidth aria-labelledby={label} value={isChosen ? loading.bar : null} onChange={(_, next: number | null) => next !== null && onLoad({ ...loading, bar: next })}>
        {BARS[unit].map((bar) => (
          <ToggleButton key={bar} value={bar} disabled={isTooHeavy({ ...loading, bar }, unit)} sx={{ px: 0.5, whiteSpace: "nowrap" }}>
            {bar === NO_BAR ? "None" : `${digits(bar)} ${unit}`}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Box>
  );
}
