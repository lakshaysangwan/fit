import Box from "@mui/material/Box";
import { type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { ChartData } from "@/lib/chart";
import { WIDE } from "@/theme";

/** Same for every chart, so nothing below moves when the period or the figure changes. */
const CHART_HEIGHT = { xs: 232, [WIDE]: 296 };
/** Room above the highest mark for the label of a bar or point that reaches it, in px. */
const HEADROOM = 24;
/** From here on towards an edge, labels lean inwards, as centred ones would stick out. Fits labels of up to twice this. */
const EDGE = 0.2;

/** Narrower than this, counted in letters so that it grows with the text size, a line's dates only fit at its two ends. */
const ONLY_END_DATES = "@container (max-width: 14rem)";

const percent = (share: number) => `${share * 100}%`;
/** How far a label at this place shifts left, so that it never leaves the chart. */
export function shiftAt(x: number): string {
  const inside = Math.min(1, Math.min(x, 1 - x) / EDGE) / 2;
  return percent(x < 0.5 ? -inside : inside - 1);
}

interface Props {
  /** What the chart shows, for people who cannot see it. The values themselves are in the table beside it. */
  label: string;
  data: ChartData;
  active: number | null;
  onActive(index: number | null): void;
  /** Room at both sides for dots that stand on the edge, in px. */
  inset?: number;
  children: ReactNode;
}

/** The marks, lines and dates around a chart. Touching, pointing at or stepping through it picks out one value. */
export function ChartFrame({ label, data, active, onActive, inset = 0, children }: Props) {
  const { items, marks, dates } = data;
  const nearest = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - left - inset) / (width - 2 * inset);
    onActive(items.reduce((best, item, i) => (Math.abs(item.x - x) < Math.abs(items[best]!.x - x) ? i : best), 0));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const last = items.length - 1;
    const moves: Record<string, number | null> = { ArrowLeft: Math.max(0, (active ?? items.length) - 1), ArrowRight: Math.min(last, (active ?? -1) + 1), Home: 0, End: last, Escape: null };
    if (!(event.key in moves)) return;
    event.preventDefault();
    onActive(moves[event.key]!);
  };
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gridTemplateRows: "minmax(0, 1fr) auto", columnGap: 1, rowGap: 0.75, height: CHART_HEIGHT, pt: `${HEADROOM}px`, fontSize: "0.75rem", lineHeight: 1.3, color: "text.secondary" }}>
      {/* All labels share one cell, so the widest sets the width. */}
      <Box aria-hidden sx={{ display: "grid", justifyItems: "end" }}>
        {marks.map((mark) => (
          <Box key={mark.label} component="span" sx={{ gridArea: "1 / 1", position: "relative", top: percent(1 - mark.at), height: 0, whiteSpace: "nowrap" }}>
            <Box component="span" sx={{ display: "block", transform: "translateY(-50%)" }}>
              {mark.label}
            </Box>
          </Box>
        ))}
      </Box>
      <Box
        role="img"
        aria-label={label}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={nearest}
        onPointerMove={nearest}
        // A finger lifts to read the value; a mouse that leaves is done reading.
        onPointerLeave={(event) => event.pointerType === "mouse" && onActive(null)}
        onBlur={() => onActive(null)}
        sx={{ position: "relative", touchAction: "pan-y", borderRadius: 1, "&:focus": { outline: "none" }, "&:focus-visible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 4 } }}
      >
        {marks.map((mark) => (
          <Box key={mark.label} sx={{ position: "absolute", insetInline: 0, bottom: percent(mark.at), height: "1px", bgcolor: "divider" }} />
        ))}
        <Box sx={{ position: "absolute", insetBlock: 0, insetInline: `${inset}px` }}>{children}</Box>
      </Box>
      <Box aria-hidden sx={{ gridColumn: 2, position: "relative", height: "1.3em", mx: `${inset}px`, containerType: "inline-size" }}>
        {dates.map(({ label: text, at }, i) => (
          <Box key={at} component="span" sx={{ position: "absolute", left: percent(at), transform: `translateX(${inset ? shiftAt(at) : "-50%"})`, whiteSpace: "nowrap", [ONLY_END_DATES]: { display: inset && i > 0 && i < dates.length - 1 ? "none" : undefined } }}>
            {text}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/** A value written beside its bar or point. */
export function ValueLabel({ x, bottom, children }: { x: number; bottom: string; children: string }) {
  return (
    <Box component="span" sx={{ position: "absolute", left: percent(x), bottom, transform: `translateX(${shiftAt(x)})`, whiteSpace: "nowrap", px: 0.5, borderRadius: 1, fontSize: "0.8125rem", fontWeight: 700, color: "text.primary", bgcolor: "background.paper", pointerEvents: "none" }}>
      {children}
    </Box>
  );
}
