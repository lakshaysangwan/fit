import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { useBlocker, useLocation, useNavigate, useParams } from "react-router";
import type { Workout } from "@shared/schemas";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EditDetails } from "@/components/EditDetails";
import { RedirectIfMissing } from "@/components/RedirectIfMissing";
import { WorkoutEditor } from "@/components/WorkoutEditor";
import { formatDay } from "@/lib/dates";
import { useGoBack, useSheet, useTitle } from "@/lib/hooks";
import { useNotify } from "@/lib/notify";
import { countPlanned, needsTidying, tidied } from "@/lib/pastWorkout";
import { useStore } from "@/lib/store";
import { countDone, type Saved } from "@/lib/training";

/** The width of the editor below it. */
const MAX_WIDTH = 1120;

export function EditWorkout() {
  const { id } = useParams();
  const { finished } = useStore();
  const workout = finished.find((w) => w.id === id);
  return workout ? <EditFinished key={workout.id} workout={workout} /> : <RedirectIfMissing isIt={(w) => w.id === id && w.finishedAt !== null} to="/history" />;
}

function EditFinished({ workout }: { workout: Saved<Workout> }) {
  useTitle(`Edit ${workout.name}`);
  useTidyOnLeaving(workout.id);
  const { state } = useLocation() as { state: { isNew?: boolean } | null };
  const page = `/history/${workout.id}`;
  const navigate = useNavigate();
  const goBack = useGoBack(page);
  const notify = useNotify();
  const details = useSheet("details");
  const done = () => {
    const left = countPlanned(workout);
    if (left && countDone(workout)) notify(left === 1 ? "1 set was not logged and is left out" : `${left} sets were not logged and are left out`);
    // A workout that was just added has no page behind this one yet.
    if (state?.isNew) void navigate(page, { replace: true });
    else goBack();
  };
  return (
    <>
      <WorkoutEditor workout={workout} finishLabel="Done" onFinish={done} header={<Header workout={workout} onDetails={details.show} onDone={done} />} />
      <EditDetails workout={workout} open={details.open} onClose={details.hide} />
      <AskWhenEmpty workout={workout} />
    </>
  );
}

function Header({ workout, onDetails, onDone }: { workout: Workout; onDetails(): void; onDone(): void }) {
  return (
    <Box component="header" sx={{ flexShrink: 0, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 0.5, width: "100%", maxWidth: MAX_WIDTH, mx: "auto", pl: 2, pr: 1, pt: 0.5 }}>
      <Box sx={{ flex: "1 1 8rem", minWidth: 0 }}>
        <Typography variant="h2" component="h1" noWrap>
          {workout.name}
        </Typography>
        <Typography noWrap sx={{ color: "text.secondary" }}>
          {formatDay(workout.startedAt)}
        </Typography>
      </Box>
      <Button onClick={onDetails} sx={{ px: 2 }}>
        Details
      </Button>
      <Button variant="contained" onClick={onDone} sx={{ px: 2.5 }}>
        Done
      </Button>
    </Box>
  );
}

/** A workout without sets cannot be kept, so leaving the page with one asks what to do. */
function AskWhenEmpty({ workout }: { workout: Saved<Workout> }) {
  const { change } = useStore();
  const notify = useNotify();
  const [{ id, ...before }] = useState(workout);
  // A dialog or sheet changes only the end of the address. That is not leaving.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => countDone(workout) === 0 && nextLocation.pathname !== currentLocation.pathname);
  const remove = async () => {
    blocker.reset?.();
    // The page leaves for the history by itself once its workout is gone.
    await change("workout", id, () => null);
    notify("Workout deleted", countDone(before) ? () => void change("workout", id, () => before) : undefined);
  };
  return (
    <ConfirmDialog
      open={blocker.state === "blocked"}
      title="Delete this workout?"
      text="It has no logged sets, so there is nothing to keep."
      confirm="Delete workout"
      cancel="Keep editing"
      onConfirm={() => void remove()}
      onCancel={() => blocker.reset?.()}
    />
  );
}

/** Takes out the sets that were added but never logged, whichever way the page is left. */
function useTidyOnLeaving(id: string): void {
  const { db, change } = useStore();
  useEffect(
    () => () => {
      void db.transaction("rw", db.records, async () => {
        const workout = (await db.live("workout")).find((w) => w.id === id);
        if (workout && needsTidying(workout)) await change("workout", id, (current) => current && tidied(current));
      });
    },
    [db, change, id],
  );
}
