import DownIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { Link } from "react-router";
import type { Workout } from "@shared/schemas";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { FinishWorkout, useCancelWorkout } from "@/components/FinishWorkout";
import { RedirectIfMissing } from "@/components/RedirectIfMissing";
import { WorkoutEditor } from "@/components/WorkoutEditor";
import { useNow, useSheet, useTitle, useWakeLock } from "@/lib/hooks";
import { useStore } from "@/lib/store";
import { countDone, type Saved } from "@/lib/training";
import { formatDuration } from "@/lib/units";

export function WorkoutPage() {
  const { active } = useStore();
  return active ? <LiveWorkout workout={active} /> : <RedirectIfMissing isIt={(w) => w.finishedAt === null} to="/" />;
}

function LiveWorkout({ workout }: { workout: Saved<Workout> }) {
  useTitle(workout.name);
  useWakeLock();
  const finish = useSheet("finish");
  const cancel = useCancelWorkout(workout);
  const question = useSheet("cancel");
  const isEmpty = countDone(workout) === 0;
  // Without exercises there is nothing to lose, so there is nothing to ask.
  const askOrCancel = workout.entries.length ? question.show : () => void cancel();
  const leave = isEmpty ? askOrCancel : finish.show;
  return (
    <>
      <WorkoutEditor
        workout={workout}
        finishLabel={isEmpty ? "Cancel workout" : "Finish workout"}
        onFinish={leave}
        header={
          <Box component="header" sx={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 0.5, width: "100%", maxWidth: 1120, mx: "auto", pl: 0.5, pr: 1, pt: 0.5 }}>
            <IconButton component={Link} to="/" aria-label="Back to Today, the workout keeps running">
              <DownIcon />
            </IconButton>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="h2" component="h1" noWrap>
                {workout.name}
              </Typography>
              <Elapsed workout={workout} />
            </Box>
            <Button color={isEmpty ? "inherit" : "primary"} onClick={leave} sx={{ px: 2 }}>
              {isEmpty ? "Cancel" : "Finish"}
            </Button>
          </Box>
        }
      />
      {!isEmpty && <FinishWorkout workout={workout} open={finish.open} onClose={finish.hide} />}
      <ConfirmDialog
        open={question.open && isEmpty}
        title="Cancel this workout?"
        text="Nothing is logged yet, so nothing will be saved."
        confirm="Cancel workout"
        cancel="Keep going"
        onConfirm={() => void cancel()}
        onCancel={question.hide}
      />
    </>
  );
}

/** How long it has been, and how much of it is done. Skipped exercises are not waiting for anyone. */
function Elapsed({ workout }: { workout: Saved<Workout> }) {
  const now = useNow(1_000);
  const done = countDone(workout);
  const left = workout.entries.filter((entry) => !entry.skipped).flatMap((entry) => entry.sets.filter((set) => set.doneAt === null)).length;
  return (
    <Typography noWrap sx={{ color: "text.secondary" }}>
      {formatDuration((now - workout.startedAt) / 1_000)}
      {left + done > 1 && ` · ${done} of ${left + done} sets`}
    </Typography>
  );
}
