import Box from "@mui/material/Box";

const WIDTH = 52;
const HEIGHT = 24;
/** Room for the line's own width and the dot at its end, in px. */
const EDGE = 4;
const DOT_RADIUS = 3.5;
/** Two points are always a straight line, which looks like more of a trend than it is. */
const LEAST_POINTS = 3;

/** The way a number went lately, without an axis. Hidden from screen readers: the exercise's own page says it in words. */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < LEAST_POINTS) return null;
  const lowest = Math.min(...values);
  const spread = Math.max(...values) - lowest;
  const points = values.map((value, i) => ({
    x: EDGE + (i / (values.length - 1)) * (WIDTH - 2 * EDGE),
    y: spread ? HEIGHT - EDGE - ((value - lowest) / spread) * (HEIGHT - 2 * EDGE) : HEIGHT / 2,
  }));
  const last = points.at(-1)!;
  return (
    <Box component="svg" aria-hidden width={WIDTH} height={HEIGHT} sx={{ flexShrink: 0, color: "chart.line" }}>
      <polyline points={points.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r={DOT_RADIUS} fill="currentColor" />
    </Box>
  );
}
