import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { APP_NAME } from "@shared/app";
import { loginSchema, signupSchema, type User } from "@shared/schemas";
import { FreshVersion } from "@/components/FreshVersion";
import { GetApp } from "@/components/GetApp";
import { PublicLinks } from "@/components/PublicLinks";
import { GuestNotice, GuestStart } from "@/components/GuestStart";
import { PasswordField } from "@/components/PasswordField";
import { api, ApiError } from "@/lib/api";
import { useSession, type SignOutReason } from "@/lib/session";
import { AuthPage } from "./AuthPage";
import { EmailField, Form, PASSWORD_HINT, useForm, useTypedEmail } from "./form";

export const CHECK_EMAIL_PATH = "/check-email";

const WHY_SIGNED_OUT: Record<SignOutReason, { severity: "info" | "success"; text: string }> = {
  expired: { severity: "info", text: "Your session ended. Sign in again to continue. Anything you logged is still on this device." },
  deleted: { severity: "success", text: "Your account and all its data were deleted." },
};

export const isUnconfirmed = (error: unknown) => error instanceof ApiError && error.code === "email_unverified";

/** Once this succeeds, the router opens the app by itself. */
export function useSignIn() {
  const { signedIn } = useSession();
  return useCallback(
    async (email: string, password: string) => {
      const { user } = await api<{ user: User }>("POST", "/auth/login", { email, password });
      signedIn(user);
    },
    [signedIn],
  );
}

/** Email, password and the way out when the password is forgotten. Leads on to confirming the email when that is still to do. */
export function SignInForm() {
  const { waitForLink } = useSession();
  const signIn = useSignIn();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { values, message, isBusy, form, field } = useForm(loginSchema, { email: useTypedEmail(), password: "" }, async ({ email, password }) => {
    try {
      await signIn(email, password);
    } catch (error) {
      if (!isUnconfirmed(error)) throw error;
      waitForLink({ email, password, isJustSent: false });
      await navigate(CHECK_EMAIL_PATH, { replace: pathname === CHECK_EMAIL_PATH });
    }
  });
  return (
    <>
      <Form form={form} message={message}>
        <EmailField {...field("email")} />
        <PasswordField label="Password" autoComplete="current-password" {...field("password")} />
        <Button type="submit" size="large" variant="contained" loading={isBusy}>
          Sign in
        </Button>
      </Form>
      <Button component={Link} to="/forgot" state={{ email: values.email }}>
        Forgot password?
      </Button>
    </>
  );
}

/** A question with the way to the other screen beside it. */
function Otherwise({ question, children }: { question: string; children: ReactNode }) {
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", borderTop: 1, borderColor: "divider", pt: 2, color: "text.secondary", "& .MuiButton-root": { px: 1 } }}>
      {question}
      {children}
    </Box>
  );
}

export function Login() {
  const { signOutReason } = useSession();
  const why = signOutReason && WHY_SIGNED_OUT[signOutReason];
  return (
    <AuthPage title="Sign in" intro="Open your training plan and workout log.">
      {why && <Alert severity={why.severity}>{why.text}</Alert>}
      <GuestNotice />
      <SignInForm />
      <Otherwise question="New here?">
        <Button component={Link} to="/signup">
          Create an account
        </Button>
      </Otherwise>
      <GuestStart />
      <GetApp />
      <PublicLinks />
      <FreshVersion />
    </AuthPage>
  );
}

/** Whether this app asks for an invite code. Also switched on when the server turns out to want one. */
function useInviteCode() {
  const [isNeeded, setNeeded] = useState(false);
  useEffect(() => {
    void api<{ signupCodeRequired: boolean }>("GET", "/config").then(
      (config) => setNeeded(config.signupCodeRequired),
      () => undefined,
    );
  }, []);
  return { isNeeded, setNeeded };
}

export function Signup() {
  const { waitForLink } = useSession();
  const navigate = useNavigate();
  const invite = useInviteCode();
  const [takenEmail, setTakenEmail] = useState<string>();
  const { values, message, isBusy, form, field } = useForm(signupSchema, { email: useTypedEmail(), password: "", code: "" }, async ({ email, password, code }) => {
    setTakenEmail(undefined);
    try {
      await api("POST", "/auth/signup", { email, password, code });
    } catch (error) {
      if (error instanceof ApiError && error.code === "email_taken") return setTakenEmail(email);
      if (error instanceof ApiError && error.fields.code) invite.setNeeded(true);
      throw error;
    }
    waitForLink({ email, password, isJustSent: true });
    await navigate(CHECK_EMAIL_PATH);
  });
  const code = field("code");
  const isTaken = takenEmail !== undefined && takenEmail === values.email;
  return (
    <AuthPage title="Create your account" intro="Your workouts are private to you, and on every device you sign in to.">
      <GuestNotice />
      <Form form={form} message={message}>
        <EmailField {...field("email")} />
        <PasswordField label="Password" autoComplete="new-password" hint={PASSWORD_HINT} {...field("password")} />
        {invite.isNeeded && (
          <TextField
            label="Invite code"
            autoComplete="off"
            value={code.value}
            onChange={(e) => code.onChange(e.target.value)}
            error={!!code.error}
            helperText={code.error ?? "From the person who runs this app."}
            slotProps={{ htmlInput: { maxLength: 100, autoCapitalize: "none" } }}
          />
        )}
        {isTaken && <Alert severity="info">You already have an account with this email. Sign in instead.</Alert>}
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          By creating an account you agree to the privacy policy. {APP_NAME} is for people aged 18 and over.
        </Typography>
        {!isTaken && (
          <Button type="submit" size="large" variant="contained" loading={isBusy}>
            Create account
          </Button>
        )}
      </Form>
      {isTaken ? (
        <>
          <Button size="large" variant="contained" component={Link} to="/login" state={{ email: values.email }}>
            Sign in
          </Button>
          <Button component={Link} to="/forgot" state={{ email: values.email }}>
            Forgot password?
          </Button>
        </>
      ) : (
        <Otherwise question="Already have an account?">
          <Button component={Link} to="/login" state={{ email: values.email }}>
            Sign in
          </Button>
        </Otherwise>
      )}
      <GuestStart />
      <GetApp />
      <PublicLinks />
      <FreshVersion />
    </AuthPage>
  );
}
