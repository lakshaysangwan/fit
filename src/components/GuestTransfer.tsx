import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { guestSummary, keepGuest, moveGuestData, readGuest, type GuestSummary } from "@/lib/guest";
import { useStore } from "@/lib/store";

const count = (n: number, one: string) => (n === 0 ? [] : [`${n} ${n === 1 ? one : `${one}s`}`]);
const contents = ({ workouts, routines }: GuestSummary) => [...count(workouts, "workout"), ...count(routines, "routine")].join(" and ") || "data";

/**
 * Comes before the app when someone signs in after using it as a guest. An empty account simply takes the data over. One
 * that already holds something is asked about first.
 */
export function GuestTransfer({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  const { user, db, sync } = useStore();
  const { now: syncNow } = sync;
  const [isDone, setDone] = useState(() => readGuest()?.state !== "waiting");
  const [question, setQuestion] = useState<GuestSummary>();
  const [hasFailed, setFailed] = useState(false);

  const move = useCallback(async () => {
    setFailed(false);
    setQuestion(undefined);
    try {
      await moveGuestData(db);
      setDone(true);
      syncNow();
    } catch {
      setFailed(true);
    }
  }, [db, syncNow]);

  useEffect(() => {
    if (isDone || question || hasFailed) return;
    let isStale = false;
    guestSummary(db).then(
      (summary) => {
        if (isStale) return;
        if (summary.isAccountEmpty || summary.isNothingNew) void move();
        else setQuestion(summary);
      },
      () => void (isStale || setFailed(true)),
    );
    return () => {
      isStale = true;
    };
    // Looks once. Later changes to the account must not take the question away.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  if (isDone) return children;
  const leaveOut = () => {
    keepGuest();
    setDone(true);
  };
  if (!question && !hasFailed) return fallback;
  return (
    <Box component="main" sx={{ minHeight: "100dvh", display: "grid", alignContent: "center", gap: 2, maxWidth: 480, mx: "auto", p: 3 }}>
      <Typography variant="h1">{question ? "Add your guest workouts?" : "Your guest workouts are not in your account yet"}</Typography>
      {question ? (
        <>
          <Typography>
            This phone has {contents(question)} from before you signed in. <strong>{user.email}</strong> already has data of its own.
          </Typography>
          <Typography sx={{ color: "text.secondary" }}>Nothing in your account is replaced. It keeps its own settings, and its own weekly plan if it has one.</Typography>
        </>
      ) : (
        <Alert severity="error">Something went wrong. They are still safe on this phone.</Alert>
      )}
      <Button size="large" variant="contained" onClick={() => void move()}>
        {question ? "Add to my account" : "Try again"}
      </Button>
      <Button onClick={leaveOut}>Leave them out</Button>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        If you leave them out, they stay on this phone. To see them again, sign out and open the guest workouts.
      </Typography>
    </Box>
  );
}
