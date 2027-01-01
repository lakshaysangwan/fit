import DoneIcon from "@mui/icons-material/CheckCircleRounded";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { Metric, Routine, Settings, WorkoutEntry, WorkoutSet } from "@shared/schemas";
import { useLastTime } from "@/lib/start";
import { useStore } from "@/lib/store";
import { formatSet, isLoggable, planSets, type Saved } from "@/lib/training";

/** Mirror the workout logger's prefill, including the routine-specific history for runs. */
export function RoutineExercises({ routine }: { routine: Saved<Routine> }) {
  const lastTime = useLastTime();
  const entries = routine.items.map(({ id, exerciseId, sets }) => ({
    id,
    exerciseId,
    sets: planSets(lastTime(exerciseId, routine.id)?.sets ?? [], sets),
  }));
  return <ExerciseTable entries={entries} planned />;
}

interface SetGroup {
  count: number;
  value: string;
  done: boolean;
}

/** A change in weight or reps gets its own line. Three identical sets still take one line. */
function groupSets(sets: WorkoutSet[], metric: Metric, settings: Settings): SetGroup[] {
  const groups: SetGroup[] = [];
  for (const set of sets) {
    const value = metric === "weight_reps" && set.weightG === null && set.plates === null && set.reps === null ? "–" : formatSet(set, metric, settings);
    const done = set.doneAt !== null;
    const last = groups.at(-1);
    if (last && last.value === value && last.done === done) last.count++;
    else groups.push({ count: 1, value, done });
  }
  return groups;
}

function valuesHeading(metrics: Metric[]) {
  if (metrics.every((m) => m === "weight_reps")) return "Weight × reps";
  if (metrics.every((m) => m === "reps")) return "Reps / load";
  if (metrics.every((m) => m === "duration")) return "Time";
  if (metrics.every((m) => m === "distance_duration")) return "Distance / time";
  return "Set details";
}

const inset = { xs: 2, sm: 3 };
const rowInset = { xs: 1.375, sm: 1.875 };

export function ExerciseTable({ entries, planned = false }: { entries: WorkoutEntry[]; planned?: boolean }) {
  const { exerciseOf, settings } = useStore();
  if (!entries.length) return null;
  const exercises = entries.map(({ id, exerciseId, sets, skipped }) => ({ ...exerciseOf(exerciseId), id, sets, skipped }));
  const hasHistory = planned && exercises.some(({ sets, metric }) => sets.some((s) => isLoggable(s, metric)));

  return (
    <Box sx={{ containerType: "inline-size" }}>
      <Box
        component="table"
        aria-label="Exercises"
        sx={{
          width: "100%",
          tableLayout: "fixed",
          borderCollapse: "collapse",
          overflowWrap: "anywhere",
          fontSize: { xs: "0.9375rem", sm: "1rem" },
          "& thead, & tbody": { borderTop: 1, borderColor: "divider" },
          "& th, & td": { p: 0.5, fontWeight: 600 },
          "& th:first-of-type": { pl: inset, textAlign: "left" },
          "& tr > :last-child": { pr: inset, textAlign: "right" },
          "& thead": { bgcolor: "background.default", color: "text.secondary", fontSize: "0.8125rem" },
          "& thead th": { py: 1.25 },
          "& tbody tr:first-of-type > *": { pt: rowInset },
          "& tbody tr:last-of-type > *, & tbody th": { pb: rowInset },
          "& tbody td": { textAlign: "center" },
          // Make room for enlarged text by giving each exercise name the full width.
          "@container (max-width: 17rem)": {
            "&, & thead, & tbody": { display: "block" },
            "& tr": { display: "grid", gridTemplateColumns: "30% 70%" },
            "& thead th:first-of-type": { display: "none" },
            "& thead th": { width: "auto" },
            "& tbody th": { gridColumn: "1 / -1", pr: 2, pb: 0.5 },
            "& tbody tr:first-of-type td": { pt: 0.5 },
          },
        }}
      >
        <thead>
          <tr>
            <th scope="col">Exercise</th>
            <Box component="th" scope="col" sx={{ width: "16%" }}>Sets</Box>
            <Box component="th" scope="col" sx={{ width: { xs: "38%", sm: "32%" } }}>{valuesHeading(exercises.map((e) => e.metric))}</Box>
          </tr>
        </thead>
        {exercises.map(({ id, name, metric, sets, skipped }) => {
          const groups = groupSets(sets, metric, settings);
          if (!groups.length) groups.push({ value: "–", count: 0, done: false });
          return (
            <tbody key={id}>
              {groups.map(({ value, done, count }, index) => (
                <tr key={index}>
                  {index === 0 && (
                    <th scope="rowgroup" rowSpan={groups.length}>
                      {name}
                      {skipped && <Typography variant="body2" sx={{ color: "text.secondary" }}>Skipped</Typography>}
                    </th>
                  )}
                  <td>{count}</td>
                  <Box component="td" sx={{ color: done ? "primary.main" : value === "–" ? "text.secondary" : "text.primary" }}>
                    {done && <DoneIcon titleAccess="Logged" sx={{ verticalAlign: "middle", fontSize: "1rem", mr: 0.5 }} />}
                    {value}
                  </Box>
                </tr>
              ))}
            </tbody>
          );
        })}
      </Box>
      {planned && (
        <Typography variant="body2" sx={{ px: inset, py: 1.5, borderTop: 1, borderColor: "divider", color: "text.secondary" }}>
          {hasHistory ? "Prefilled from your previous sets." : "Log your first sets to see your numbers here."}
        </Typography>
      )}
    </Box>
  );
}
