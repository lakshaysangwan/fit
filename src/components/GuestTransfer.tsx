import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useEffect, useState, type ReactNode } from "react";
import { forgetGuest, guestSummary, keepGuest, moveGuestData, readGuest, type GuestSummary } from "@/lib/guest";
import { useStore } from "@/lib/store";

/** Asks before adding guest data to an account. */
export function GuestTransfer({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  const { user, db, sync } = useStore();
  const [isDone, setDone] = useState(() => readGuest()?.state !== "waiting");
  const [question, setQuestion] = useState<GuestSummary>();
  const [hasFailed, setFailed] = useState(false);
  const [isMoving, setMoving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const move = async () => {
    setFailed(false);
    setMoving(true);
    try {
      await moveGuestData(db);
      setDone(true);
      sync.now();
    } catch {
      setFailed(true);
    } finally {
      setMoving(false);
    }
  };

  useEffect(() => {
    if (readGuest()?.state !== "waiting") return;
    let isStale = false;
    guestSummary(db).then(
      (summary) => {
        if (isStale) return;
        if (summary.isNothingNew) {
          if (summary.contents) keepGuest();
          else forgetGuest();
          setDone(true);
        } else {
          setQuestion(summary);
        }
      },
      () => void (isStale || setFailed(true)),
    );
    return () => {
      isStale = true;
    };
  }, [attempt, db]);

  if (isDone) return children;
  if (!question && !hasFailed) return fallback;
  const leaveOut = () => {
    keepGuest();
    setDone(true);
  };
  const retry = () => {
    setFailed(false);
    setAttempt((value) => value + 1);
  };

  return (
    <Box component="main" sx={{ minHeight: "100dvh", display: "grid", alignContent: "center", gap: 2, maxWidth: 480, mx: "auto", p: 3 }}>
      <Typography variant="h1">{question ? "Add your guest workouts?" : "Your guest workouts are still on this phone"}</Typography>
      {question && (
        <>
          <Typography>
            This phone has {question.contents} from before you signed in. Add them to <strong>{user.email}</strong>?
          </Typography>
          {!question.isAccountEmpty && <Typography sx={{ color: "text.secondary" }}>Your existing workouts, settings and weekly plan stay in your account.</Typography>}
        </>
      )}
      {hasFailed && <Alert severity="error">Something went wrong. Your guest data is still on this phone.</Alert>}
      {question ? (
        <Button size="large" variant="contained" loading={isMoving} onClick={() => void move()}>
          Add to my account
        </Button>
      ) : (
        <Button size="large" variant="contained" onClick={retry}>Try again</Button>
      )}
      <Button disabled={isMoving} onClick={leaveOut}>Leave them out</Button>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        If you leave them out, they stay on this phone. You can add or delete them later in Settings.
      </Typography>
    </Box>
  );
}
