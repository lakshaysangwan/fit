import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { emailSchema, resetSchema } from "@shared/schemas";
import { PasswordField } from "@/components/PasswordField";
import { api, ApiError } from "@/lib/api";
import { isGuest } from "@/lib/guest";
import { native } from "@/lib/native";
import { useSession } from "@/lib/session";
import { AuthPage } from "./AuthPage";
import { CHECK_EMAIL_PATH, useSignIn } from "./SignIn";
import { EmailField, Form, PASSWORD_HINT, useForm, useTypedEmail } from "./form";

/** What is kept in place of a link that has done its work. Too short to be a real one. */
const USED = "used";

/**
 * The secret part of an emailed link, which comes after `#`. It leaves the address bar at once, so it never stays in
 * the browser history, and waits in this tab until it is used, so a page that the phone reloads still works.
 */
function useEmailLink(purpose: "verify" | "reset") {
  const key = `fit.link.${purpose}`;
  const { hash } = useLocation();
  const [token, setToken] = useState(() => hash.slice(1) || sessionStorage.getItem(key));
  useLayoutEffect(() => {
    if (token) sessionStorage.setItem(key, token);
    else sessionStorage.removeItem(key);
    // An older link can finish rendering while a new link is opening in the same tab.
    if (hash && window.location.hash === hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, [hash, key, token]);
  useEffect(() => {
    // A newer link pasted into the same tab only changes the part after #, which loads nothing by itself.
    const reload = () => { if (window.location.hash) window.location.reload(); };
    window.addEventListener("hashchange", reload);
    return () => window.removeEventListener("hashchange", reload);
  }, []);
  const markUsed = useCallback(() => setToken(USED), []);
  const forget = useCallback(() => setToken(null), []);
  return { token: token === USED ? null : token, isUsed: token === USED, markUsed, forget };
}

/** The server refused the link itself, so trying again cannot help. */
const isBadLink = (error: unknown) => error instanceof ApiError && error.code === "validation" && !error.fields.password;

export function Verify() {
  const { token, isUsed, markUsed, forget } = useEmailLink("verify");
  const [problem, setProblem] = useState<Error>();
  const isSent = useRef(false);
  const confirm = useCallback(async () => {
    setProblem(undefined);
    try {
      await api("POST", "/auth/verify", { token });
      markUsed();
    } catch (error) {
      setProblem(error as Error);
      if (isBadLink(error)) forget();
    }
  }, [token, markUsed, forget]);
  useEffect(() => {
    // A link works once, and React runs effects twice in development.
    if (!token || isSent.current) return;
    isSent.current = true;
    void confirm();
  }, [token, confirm]);

  const signIn = (
    <Button size="large" variant="contained" component={Link} to="/login">
      Sign in
    </Button>
  );
  if (isUsed) return <EmailConfirmed signIn={signIn} />;
  if (!token) {
    const [title, intro] = problem
      ? ["This link did not work", "It has expired or was already used. If you have confirmed your email before, just sign in. If not, you can get a new link there."]
      : ["Open the link from your email", "Open it again from the email, or sign in to get a new one."];
    return (
      <AuthPage title={title!} intro={intro}>
        {signIn}
      </AuthPage>
    );
  }
  if (!problem) return <AuthPage title="Confirming your email…" />;
  return (
    <AuthPage title="Your email is not confirmed yet">
      <Alert severity="error">{problem.message}</Alert>
      <Button size="large" variant="contained" onClick={() => void confirm()}>
        Try again
      </Button>
    </AuthPage>
  );
}

/** In the app, the link opens where someone is waiting for it, so the password they have just typed can sign them in. */
function EmailConfirmed({ signIn }: { signIn: ReactNode }) {
  const { user, unconfirmed } = useSession();
  const navigate = useNavigate();
  const logIn = useSignIn();
  const [isBusy, setBusy] = useState(false);
  const { email, password } = unconfirmed ?? {};
  const isMember = !!user && !isGuest(user);
  if (!isMember && !(email && password)) {
    return (
      <AuthPage title="Email confirmed" intro={native ? "Sign in to continue." : "Go back to the app to continue, or sign in here."}>
        {signIn}
      </AuthPage>
    );
  }
  const goOn = async () => {
    setBusy(true);
    try {
      if (!isMember) await logIn(email!, password!);
      await navigate("/", { replace: true });
    } catch {
      // That page has an answer for everything that can go wrong here.
      await navigate(CHECK_EMAIL_PATH, { replace: true });
    }
  };
  return (
    <AuthPage title="Email confirmed" intro="Everything is ready.">
      <Button size="large" variant="contained" loading={isBusy} onClick={() => void goOn()}>
        Continue
      </Button>
    </AuthPage>
  );
}

const newPasswordSchema = resetSchema.pick({ password: true });

export function Reset() {
  const { token, isUsed, markUsed, forget } = useEmailLink("reset");
  const { signedOut } = useSession();
  const [isRefused, setRefused] = useState(false);
  const { message, isBusy, form, field } = useForm(newPasswordSchema, { password: "" }, async ({ password }) => {
    try {
      await api("POST", "/auth/reset", { token, password });
    } catch (error) {
      if (!isBadLink(error)) throw error;
      setRefused(true);
      return forget();
    }
    markUsed();
    // The server has just ended every session, this one included.
    void signedOut()?.catch(() => undefined);
  });
  if (isUsed) {
    return (
      <AuthPage title="Password changed" intro="Every device was signed out. Sign in with your new password.">
        <Button size="large" variant="contained" component={Link} to="/login">
          Sign in
        </Button>
      </AuthPage>
    );
  }
  if (!token) {
    return (
      <AuthPage
        title={isRefused ? "This link did not work" : "Open the link from your email"}
        intro={isRefused ? "It has expired or was already used, so your password is still the old one." : "Open it again from the email, or get a new one."}
      >
        <Button size="large" variant="contained" component={Link} to="/forgot">
          Get a new link
        </Button>
        <BackToSignIn />
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Choose a new password">
      <Form form={form} message={message}>
        <PasswordField label="New password" autoComplete="new-password" hint={PASSWORD_HINT} {...field("password")} />
        <Button type="submit" size="large" variant="contained" loading={isBusy}>
          Save password
        </Button>
      </Form>
    </AuthPage>
  );
}

export function Forgot() {
  const { state } = useLocation() as { state: { isSent?: boolean } | null };
  return state?.isSent ? <ResetSent /> : <AskForReset />;
}

const BackToSignIn = ({ email }: { email?: string }) => (
  <Button component={Link} to="/login" state={{ email }}>
    Back to sign in
  </Button>
);

function AskForReset() {
  const navigate = useNavigate();
  const { values, message, isBusy, form, field } = useForm(emailSchema, { email: useTypedEmail() }, async ({ email }) => {
    await api("POST", "/auth/forgot", { email });
    // Kept with the page in the history, so it is still there after a trip to the mail app and a reload.
    await navigate("/forgot", { state: { email, isSent: true } });
  });
  return (
    <AuthPage title="Forgot your password?" intro="Enter your email and we will send a link to choose a new one.">
      <Form form={form} message={message}>
        <EmailField {...field("email")} />
        <Button type="submit" size="large" variant="contained" loading={isBusy}>
          Send the link
        </Button>
      </Form>
      <BackToSignIn email={values.email} />
    </AuthPage>
  );
}

function ResetSent() {
  const email = useTypedEmail();
  return (
    <AuthPage
      title="Check your email"
      intro={
        <>
          If <strong>{email}</strong> has an account, a link to choose a new password is on its way. It works for 1 hour.
        </>
      }
    >
      <Button size="large" variant="contained" component={Link} to="/login" state={{ email }}>
        Back to sign in
      </Button>
      <Button component={Link} to="/forgot" state={{ email }}>
        Send it again
      </Button>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        Nothing arrived? Look in spam. If you never confirmed your email, create your account again.
      </Typography>
      <Button component={Link} to="/signup" state={{ email }}>
        Create my account again
      </Button>
    </AuthPage>
  );
}
