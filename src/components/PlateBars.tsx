import Box from "@mui/material/Box";

export type BarState = "todo" | "done" | "record";

const WIDTH = 6;
const HEIGHT = { todo: 18, done: 18, record: 22 };

interface Props {
  bars: readonly BarState[];
  /** What the bars mean, in words. Leave it out when the text beside them already says it. */
  label?: string;
}

/** The plates from the app icon, one for each set: an outline to do, filled when done, taller and gold for a record. */
export function PlateBars({ bars, label }: Props) {
  return (
    <Box role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.5, minHeight: HEIGHT.record }}>
      {bars.map((state, index) => (
        <Box
          // A bar is only its place in the row.
          key={index}
          sx={{
            boxSizing: "border-box",
            width: WIDTH,
            height: HEIGHT[state],
            borderRadius: "3px",
            transition: "background-color 200ms, height 200ms",
            ...(state === "todo" ? { border: "1.5px solid", borderColor: "surface.outlineStrong" } : { bgcolor: state === "done" ? "primary.main" : "record.main" }),
          }}
        />
      ))}
    </Box>
  );
}
