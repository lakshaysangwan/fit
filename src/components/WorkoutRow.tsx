import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { Workout } from "@shared/schemas";
import { formatFullDay, formatWeekday } from "@/lib/dates";
import { keyFigure } from "@/lib/figures";
import { useTraining } from "@/lib/progress";
import { useStore } from "@/lib/store";
import { sessionsFrom, totalsOf } from "@/lib/totals";
import type { Saved } from "@/lib/training";
import { formatMinutes } from "@/lib/units";
import { RecordMark } from "./RecordMark";
import { RowLink } from "./RowLink";
import { ScreenReaderText } from "./ScreenReaderText";

interface Props {
  workout: Saved<Workout>;
  /** The exercises a search found it by. They take the place of the whole list, where they could be cut off. */
  foundBy?: string[];
}

/** One finished workout, to be told from the others at a glance. It is an `<li>`, so put it in a `Group`. */
export function WorkoutRow({ workout, foundBy }: Props) {
  const { exerciseOf, settings } = useStore();
  const { records } = useTraining();
  const names = [...new Set(workout.entries.map((entry) => exerciseOf(entry.exerciseId).name))].join(", ");
  const totals = totalsOf(sessionsFrom([workout], exerciseOf));
  return (
    <RowLink to={`/history/${workout.id}`}>
      <DateBlock at={workout.startedAt} />
      <Box sx={{ flex: "1 1 7rem", minWidth: 0 }}>
        <Typography variant="h3" component="p" noWrap>
          {workout.name}
        </Typography>
        <Typography variant="body2" noWrap={!foundBy} sx={foundBy ? { color: "text.primary", fontWeight: 600 } : { color: "text.secondary" }}>
          {foundBy?.join(", ") ?? (names || "No sets yet")}
        </Typography>
      </Box>
      <Box sx={{ ml: "auto", textAlign: "right", whiteSpace: "nowrap" }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 0.5 }}>
          {records.has(workout.id) && <RecordMark />}
          <Typography variant="numeralS">{keyFigure(totals, settings)}</Typography>
        </Box>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {formatMinutes(workout.finishedAt! - workout.startedAt)}
        </Typography>
      </Box>
    </RowLink>
  );
}

function DateBlock({ at }: { at: number }) {
  return (
    <Box sx={{ flexShrink: 0, width: "2.75rem", textAlign: "center" }}>
      <ScreenReaderText>{formatFullDay(at)}</ScreenReaderText>
      <Typography aria-hidden variant="h2" component="p">
        {new Date(at).getDate()}
      </Typography>
      <Typography aria-hidden variant="caption" component="p" sx={{ lineHeight: 1.3, color: "text.secondary" }}>
        {formatWeekday(at)}
      </Typography>
    </Box>
  );
}
