import { useEffect, type ComponentType } from "react";
import CircularProgress from "@mui/material/CircularProgress";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { createBrowserRouter, Navigate, Outlet, useLocation, useRouteError } from "react-router";
import { RouterProvider } from "react-router/dom";
import { AppShell } from "./components/AppShell";
import { FirstDownload } from "./components/FirstDownload";
import { GuestTransfer } from "./components/GuestTransfer";
import { WELCOME_PATH } from "@shared/pages";
import { canBeGuest, isGuest } from "./lib/guest";
import { native } from "@/lib/native";
import { useSession } from "./lib/session";
import { StoreProvider } from "./lib/store";
import { CheckEmail } from "./pages/auth/CheckEmail";
import { Forgot, Reset, Verify } from "./pages/auth/EmailLinks";
import { CHECK_EMAIL_PATH, Login, Signup } from "./pages/auth/SignIn";
import { ExerciseDetail } from "./pages/ExerciseDetail";
import { EditWorkout } from "./pages/EditWorkout";
import { History } from "./pages/History";
import { Progress } from "./pages/Progress";
import { RoutineEditor } from "./pages/RoutineEditor";
import { Routines } from "./pages/Routines";
import { Running } from "./pages/Running";
import { Licences } from "./pages/Licences";
import { Settings } from "./pages/Settings";
import { Today } from "./pages/Today";
import { WeekPage } from "./pages/WeekPage";
import { WeekPreview, WeekStart } from "./pages/WeekStart";
import { WorkoutDetail } from "./pages/WorkoutDetail";
import { WorkoutPage } from "./pages/WorkoutPage";

function Splash() {
  return (
    <Box sx={{ height: "100dvh", display: "grid", placeItems: "center" }}>
      <CircularProgress aria-label="Loading" />
    </Box>
  );
}

/** Someone signed out at the start page, in a browser where the app is installed. The server sends others there itself. */
function ToWelcome() {
  useEffect(() => window.location.replace(WELCOME_PATH), []);
  return <Splash />;
}

function SignedIn() {
  const { user, isNewcomer } = useSession();
  const { pathname } = useLocation();
  if (user === undefined) return <Splash />;
  // The Android app has no such page: it starts at the sign-in page.
  if (user === null) return isNewcomer && pathname === "/" && !canBeGuest() ? <ToWelcome /> : <Navigate to="/login" replace />;
  return (
    <StoreProvider key={user.id} user={user} fallback={<Splash />} firstDownload={(state) => <FirstDownload {...state} />}>
      <GuestTransfer fallback={<Splash />}>
        <AppShell />
      </GuestTransfer>
    </StoreProvider>
  );
}

/** A guest can come here too, to get an account. */
function SignedOut() {
  const { user } = useSession();
  return user && !isGuest(user) ? <Navigate to="/" replace /> : <Outlet />;
}

/** Starts afresh for a second link while the page of the first one is still open. */
function EmailLink({ Page }: { Page: ComponentType }) {
  return <Page key={useLocation().key} />;
}

function Crash() {
  console.error(useRouteError());
  return (
    <Box sx={{ minHeight: "100dvh", display: "grid", placeContent: "center", justifyItems: "center", gap: 2, p: 3, textAlign: "center" }}>
      <Typography variant="h1">Something went wrong</Typography>
      <Typography sx={{ color: "text.secondary" }}>Your workouts are safe on this device.</Typography>
      <Button variant="contained" size="large" onClick={() => window.location.assign("/")}>
        Reload the app
      </Button>
    </Box>
  );
}

const router = createBrowserRouter([
  {
    errorElement: <Crash />,
    children: [
      {
        element: <SignedOut />,
        children: [
          { path: "/login", element: <Login /> },
          { path: "/signup", element: <Signup /> },
          { path: CHECK_EMAIL_PATH, element: <CheckEmail /> },
          { path: "/forgot", element: <Forgot /> },
        ],
      },
      // Email links work whether or not this browser is signed in.
      { path: "/verify", element: <EmailLink Page={Verify} /> },
      { path: "/reset", element: <EmailLink Page={Reset} /> },
      {
        element: <SignedIn />,
        children: [
          { path: "/", element: <Today /> },
          { path: "/week", element: <WeekPage /> },
          { path: "/week/start", element: <WeekStart /> },
          { path: "/week/start/:id", element: <WeekPreview /> },
          { path: "/workout", element: <WorkoutPage /> },
          { path: "/routines", element: <Routines /> },
          { path: "/routines/:id", element: <RoutineEditor /> },
          { path: "/history", element: <History />, children: [{ path: ":id", element: <WorkoutDetail /> }] },
          { path: "/history/:id/edit", element: <EditWorkout /> },
          {
            path: "/progress",
            element: <Progress />,
            children: [
              { path: "running", element: <Running /> },
              { path: ":id", element: <ExerciseDetail /> },
            ],
          },
          { path: "/settings", element: <Settings /> },
          { path: "/settings/licences", element: <Licences /> },
          { path: "*", element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);

// One step forward, so that the back button returns to what was open.
native?.onLink((page, isFirst) => void router.navigate(page, { replace: isFirst }));

export function App() {
  return <RouterProvider router={router} />;
}
