import ListIcon from "@mui/icons-material/FormatListBulletedRounded";
import Box from "@mui/material/Box";

/** Marks a routine wherever one can be chosen: a list in a square. Exercises are plain names without it. */
export function RoutineBadge({ quiet = false }: { quiet?: boolean }) {
  return (
    <Box
      aria-hidden
      sx={{
        flexShrink: 0,
        display: "grid",
        placeItems: "center",
        width: 40,
        height: 40,
        borderRadius: 2.5,
        ...(quiet ? { bgcolor: "surface.control", color: "text.secondary" } : { bgcolor: "tonal.main", color: "tonal.contrastText" }),
      }}
    >
      <ListIcon />
    </Box>
  );
}
