import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { Link, useNavigate } from "react-router";
import { canBeGuest, isGuest, readGuest } from "@/lib/guest";
import { useSheet } from "@/lib/hooks";
import { useSession } from "@/lib/session";

/** The way into the app without an account, or back into it for someone who is a guest already. */
export function GuestStart() {
  const { user, continueAsGuest } = useSession();
  const navigate = useNavigate();
  const warning = useSheet("guest");
  if (!canBeGuest()) return null;
  if (user && isGuest(user)) {
    return (
      <Button component={Link} to="/">
        Back to my workouts
      </Button>
    );
  }
  const start = () => {
    continueAsGuest();
    void navigate("/", { replace: true });
  };
  if (readGuest()) return <Button onClick={start}>Open the guest workouts on this phone</Button>;
  return (
    <>
      <Button onClick={warning.show}>Continue without an account</Button>
      <Dialog open={warning.open} onClose={warning.hide} maxWidth="xs">
        <DialogTitle>Use Fit without an account?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Your workouts stay only on this phone. If you uninstall Fit, clear its data or lose the phone, they are gone for good. You can create an account later and keep them.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={warning.hide}>Go back</Button>
          <Button variant="contained" onClick={start}>
            Continue
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

/** Tells a guest that getting an account does not mean starting again. */
export function GuestNotice() {
  const { user } = useSession();
  return user && isGuest(user) ? <Alert severity="info">The workouts on this phone can move into your account once you are signed in.</Alert> : null;
}
