import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Link, Navigate } from "react-router";
import { api, ApiError } from "@/lib/api";
import { useSession, type Unconfirmed } from "@/lib/session";
import { AuthPage } from "./AuthPage";
import { isUnconfirmed, SignInForm, useSignIn } from "./SignIn";

/** The server blocks the sixth sign-in within a minute, so this leaves room for the person's own tries. */
const MIN_BETWEEN_TRIES_MS = 15_000;
/** Long enough for an email to arrive before anyone asks for another. */
const RESEND_AFTER_MS = 60_000;

/**
 * Waits for the emailed link. It may open in another browser (an iPhone opens it in Safari, not in the installed app),
 * so this screen signs in by itself once the person is back.
 */
export function CheckEmail() {
  const { unconfirmed } = useSession();
  return unconfirmed ? <Waiting unconfirmed={unconfirmed} /> : <Navigate to="/login" replace />;
}

function Waiting({ unconfirmed }: { unconfirmed: Unconfirmed }) {
  const { email, isJustSent, password } = unconfirmed;
  const resend = useResend(unconfirmed);
  // After a reload the password has to be typed again, and then signing in is the main thing to do.
  const isResendMain = !isJustSent && !!password;
  const resendButton = (
    <Button size={isResendMain ? "large" : "medium"} variant={isResendMain ? "contained" : "text"} loading={resend.isBusy} disabled={resend.isTooSoon} onClick={() => void resend.send()}>
      Send a new link
    </Button>
  );
  return (
    <AuthPage
      title={isJustSent ? "Check your email" : "Confirm your email first"}
      intro={
        isJustSent ? (
          <>
            We sent an email to <strong>{email}</strong>. Open the link in it, then come back here. It can take a minute, and it may be in spam.
          </>
        ) : (
          <>
            Open the link we emailed to <strong>{email}</strong> when you signed up, or get a new one.{!password && " Then sign in here."}
          </>
        )
      }
    >
      {resend.isSent && <Alert severity="success">If this address still needs confirming, a new link is on its way. Only the newest link works. We send at most 3 an hour.</Alert>}
      {resend.problem && <Alert severity="error">{resend.problem}</Alert>}
      {isResendMain && resendButton}
      {password ? <Confirmed email={email} password={password} isMain={isJustSent} /> : <SignInForm />}
      {!isResendMain && resendButton}
      <Button component={Link} to="/signup" state={{ email }}>
        Use a different email
      </Button>
    </AuthPage>
  );
}

function useResend(unconfirmed: Unconfirmed) {
  const { waitForLink } = useSession();
  const [isBusy, setBusy] = useState(false);
  const [isSent, setSent] = useState(false);
  const [isTooSoon, setTooSoon] = useState(false);
  const [problem, setProblem] = useState<string>();
  useEffect(() => {
    if (!isTooSoon) return;
    const timer = window.setTimeout(() => setTooSoon(false), RESEND_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [isTooSoon]);
  const send = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      await api("POST", "/auth/verify/resend", { email: unconfirmed.email });
      waitForLink({ ...unconfirmed, isJustSent: true });
      setSent(true);
      setTooSoon(true);
    } catch (error) {
      setProblem((error as Error).message);
    }
    setBusy(false);
  };
  return { isBusy, isSent, isTooSoon, problem, send };
}

/** One quiet try each time the person comes back here. Most come back because they have just opened the link. */
function useTryOnReturn(attempt: () => Promise<void>) {
  const lastTry = useRef(0);
  const onReturn = useEffectEvent(() => {
    if (document.visibilityState !== "visible" || Date.now() - lastTry.current < MIN_BETWEEN_TRIES_MS) return;
    lastTry.current = Date.now();
    void attempt().catch((error: unknown) => {
      // A wrong password stays wrong, and the server locks an address after too many of them.
      if (error instanceof ApiError && !isUnconfirmed(error)) lastTry.current = Infinity;
    });
  });
  useEffect(() => {
    const listener = () => onReturn();
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  }, []);
}

/** "I confirmed my email", with an answer for every way that can go. */
function Confirmed({ email, password, isMain }: { email: string; password: string; isMain: boolean }) {
  const signIn = useSignIn();
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  useTryOnReturn(() => signIn(email, password));
  const confirm = async () => {
    setBusy(true);
    setError(undefined);
    await signIn(email, password).catch(setError);
    setBusy(false);
  };
  // The server's text may send them to "Forgot password", so it has to be here.
  const isLimited = error instanceof ApiError && error.code === "rate_limited";
  if (error instanceof ApiError && error.code === "unauthenticated") return <WrongPassword email={email} />;
  return (
    <>
      {isUnconfirmed(error) && <Alert severity="info">Not confirmed yet. Open the link in the email first.</Alert>}
      {error && !isUnconfirmed(error) && <Alert severity="error">{error.message}</Alert>}
      {isLimited && (
        <Button component={Link} to="/forgot" state={{ email }}>
          Forgot password?
        </Button>
      )}
      <Button size={isMain ? "large" : "medium"} variant={isMain ? "contained" : "text"} loading={isBusy} onClick={() => void confirm()}>
        I confirmed my email
      </Button>
    </>
  );
}

/** Happens when someone signed up with this address again before it was confirmed: the latest password counts. */
function WrongPassword({ email }: { email: string }) {
  return (
    <>
      <Alert severity="error">That password does not match. If you already had an account, sign in with your old password or reset it.</Alert>
      <Button size="large" variant="contained" component={Link} to="/login" state={{ email }}>
        Sign in with my old password
      </Button>
      <Button component={Link} to="/forgot" state={{ email }}>
        Reset my password
      </Button>
    </>
  );
}
