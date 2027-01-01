import DoneIcon from "@mui/icons-material/CheckRounded";
import Box from "@mui/material/Box";
import type { Theme } from "@mui/material/styles";
import { dayStateOf, type AgendaItem, type DayState } from "@/lib/week";

const SIZE = 32;

/** What the marks mean, in words, for lists and screen readers. */
export const STATE_TEXT: Record<DayState, string> = { done: "done", planned: "planned", open: "still open", rest: "rest day" };

/** Two or more sessions show as plates, like the sets of an exercise. */
function Plates({ count }: { count: number }) {
  return (
    <Box sx={{ display: "flex", gap: "3px" }}>
      {Array.from({ length: count }, (_, i) => (
        <Box key={i} sx={{ width: 3, height: 12, borderRadius: "1.5px", bgcolor: "currentColor" }} />
      ))}
    </Box>
  );
}

/** One day as a mark: filled when done, a ring when planned, dashed when still open, a dot for rest. */
export function DayMarker({ items, isToday }: { items: AgendaItem[]; isToday: boolean }) {
  const state = dayStateOf(items);
  const ring = isToday ? { border: "2px solid", borderColor: "text.primary" } : { border: "1.5px solid", borderColor: "surface.outlineStrong" };
  const look = {
    done: { bgcolor: "primary.main", color: "primary.contrastText", ...(isToday && { outline: "2px solid", outlineColor: (t: Theme) => t.vars!.palette.text.primary, outlineOffset: "2px" }) },
    planned: ring,
    open: { ...ring, borderStyle: "dashed" },
    rest: isToday ? ring : {},
  }[state];
  const toDo = items.filter((item) => item.status !== "done").length;
  return (
    <Box aria-hidden sx={{ flexShrink: 0, display: "grid", placeItems: "center", width: SIZE, height: SIZE, borderRadius: "50%", color: "text.primary", ...look }}>
      {state === "done" && <DoneIcon sx={{ fontSize: 20 }} />}
      {state === "rest" && <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: "surface.outlineStrong" }} />}
      {(state === "planned" || state === "open") && toDo > 1 && <Plates count={toDo} />}
    </Box>
  );
}
