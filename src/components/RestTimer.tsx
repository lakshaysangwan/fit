import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { addRest, MORE_REST_S, skipRest, type Rest } from "@/lib/rest";
import { formatDuration } from "@/lib/units";

/** With very large text only the time itself still fits beside the buttons. */
const LARGE_TEXT = "@container (max-width: 14rem)";

/** The countdown after a set. It fills its parent, and turns green when it is time to go. */
export function RestTimer({ rest }: { rest: Rest }) {
  const { leftS, totalS, isOver } = rest;
  return (
    <Box
      sx={{
        containerType: "inline-size",
        position: "relative",
        display: "flex",
        alignItems: "center",
        height: "100%",
        pl: 2,
        pr: 0.5,
        borderRadius: 3,
        overflow: "hidden",
        bgcolor: isOver ? "primary.main" : "surface.control",
        color: isOver ? "primary.contrastText" : "text.primary",
        transition: "background-color 200ms",
      }}
    >
      {!isOver && <Elapsed part={1 - leftS / totalS} />}
      {isOver ? (
        <Box sx={{ flex: 1, minWidth: 0, fontSize: "min(1.375rem, 10cqi)", fontWeight: 700, whiteSpace: "nowrap" }}>Rest is over</Box>
      ) : (
        <Box role="timer" aria-label="Rest" sx={{ position: "relative", flex: 1, minWidth: 0, display: "flex", alignItems: "baseline", gap: 1 }}>
          <Box component="span" sx={{ fontWeight: 600, [LARGE_TEXT]: { display: "none" } }}>
            Rest
          </Box>
          <Box component="span" sx={{ typography: "numeralM", [LARGE_TEXT]: { fontSize: "min(2.25rem, 14cqi)" } }}>
            {formatDuration(leftS)}
          </Box>
        </Box>
      )}
      {!isOver && (
        <Button color="inherit" onClick={() => addRest(rest)} sx={{ px: 1.5 }}>
          +{MORE_REST_S} s
        </Button>
      )}
      <Button color="inherit" onClick={() => skipRest(rest)} sx={{ px: 1.5 }}>
        {isOver ? "Hide" : "Skip"}
      </Button>
    </Box>
  );
}

/** The row fills up as the rest goes by, which can be seen from further away than the numbers. */
function Elapsed({ part }: { part: number }) {
  return <Box aria-hidden sx={{ position: "absolute", inset: 0, transformOrigin: "left", transform: `scaleX(${part})`, bgcolor: "action.selected", transition: "transform 1s linear" }} />;
}
