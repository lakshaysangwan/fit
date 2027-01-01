import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { Exercise, Settings, WorkoutSet } from "@shared/schemas";
import { formatAgo } from "@/lib/dates";
import { describeSet } from "@/lib/logText";

interface Props {
  last: { at: number; sets: WorkoutSet[] };
  exercise: Exercise;
  settings: Settings;
}

/** Every set of the last session, for wide screens that have the room. */
export function LastTime({ last, exercise, settings }: Props) {
  return (
    <Box sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}>
      <Typography variant="body2" component="h3" sx={{ fontWeight: 600, color: "text.secondary" }}>
        Last time, {formatAgo(last.at)}
      </Typography>
      <Box component="ol" sx={{ m: 0, mt: 1, p: 0, listStyle: "none", display: "grid", gap: 0.5 }}>
        {last.sets.map((set, i) => (
          <Box component="li" key={i} sx={{ display: "flex", gap: 1.5, alignItems: "baseline" }}>
            <Box component="span" sx={{ minWidth: 16, color: "text.secondary" }}>
              {i + 1}
            </Box>
            <Box component="span" sx={{ typography: "numeralS" }}>
              {describeSet(set, exercise, settings)}
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
