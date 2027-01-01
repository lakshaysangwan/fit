import CalendarIcon from "@mui/icons-material/CalendarMonthOutlined";
import CalendarFilledIcon from "@mui/icons-material/CalendarMonthRounded";
import FitnessIcon from "@mui/icons-material/FitnessCenterRounded";
import HomeIcon from "@mui/icons-material/HomeOutlined";
import HomeFilledIcon from "@mui/icons-material/HomeRounded";
import ChartIcon from "@mui/icons-material/InsertChartOutlined";
import ChartFilledIcon from "@mui/icons-material/InsertChartRounded";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import SettingsFilledIcon from "@mui/icons-material/SettingsRounded";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, type RefObject } from "react";
import { Link, NavLink, NavigationType, Outlet, useLocation, useNavigationType } from "react-router";
import { useNow } from "@/lib/hooks";
import { useNotifyContext } from "@/lib/notify";
import { useRest } from "@/lib/rest";
import { useScrollMemory } from "@/lib/scroll";
import { useStore } from "@/lib/store";
import { formatDuration } from "@/lib/units";
import { RAIL_WIDTH, WIDE } from "@/theme";
import { UpdateNotice } from "./UpdateNotice";

const TABS = [
  { to: "/", label: "Today", Icon: HomeIcon, ActiveIcon: HomeFilledIcon },
  { to: "/history", label: "History", Icon: CalendarIcon, ActiveIcon: CalendarFilledIcon },
  { to: "/progress", label: "Progress", Icon: ChartIcon, ActiveIcon: ChartFilledIcon },
  { to: "/settings", label: "Settings", Icon: SettingsIcon, ActiveIcon: SettingsFilledIcon },
];
/** Pages that take the whole phone screen, where the navigation would only be in the way. */
const FULL_SCREEN = /^\/(workout|week|routines\/.+|history\/.+\/edit)$/;

export function AppShell() {
  const { pathname } = useLocation();
  const { active } = useStore();
  const isFullScreen = FULL_SCREEN.test(pathname);
  const main = useScrollMemory<HTMLElement>("main", pathname);
  usePageFocus(main);
  usePageMessages();
  return (
    <Box sx={{ display: "flex", flexDirection: { xs: "column-reverse", [WIDE]: "row" }, height: "100dvh", bgcolor: "background.default" }}>
      <Box
        sx={{
          flexShrink: 0,
          display: "flex",
          flexDirection: { xs: "column-reverse", [WIDE]: "column" },
          width: { [WIDE]: RAIL_WIDTH },
          bgcolor: { [WIDE]: "surface.nav" },
          borderRight: { [WIDE]: 1 },
          borderColor: { [WIDE]: "divider" },
        }}
      >
        <Navigation hiddenOnPhone={isFullScreen} />
        {/* Beside the page rather than over it, so the last buttons of a page are never hidden underneath. */}
        <Box sx={{ display: "grid", gap: 1, mt: { [WIDE]: "auto" }, px: { xs: 2, [WIDE]: 1 }, py: 1, "&:empty": { display: "none" } }}>
          <UpdateNotice isHidden={isFullScreen} />
          {active && pathname !== "/" && !isFullScreen && <ResumeBar name={active.name} startedAt={active.startedAt} />}
        </Box>
      </Box>
      <Box ref={main} component="main" sx={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: "auto", pt: "env(safe-area-inset-top)" }}>
        <Outlet />
      </Box>
    </Box>
  );
}

/** Moves the focus to the title of each new page, so that a screen reader announces it and Tab goes on from there. */
function usePageFocus(main: RefObject<HTMLElement | null>): void {
  const { pathname, state } = useLocation() as { pathname: string; state: { openedByItself?: boolean } | null };
  const shown = useRef<string | null>(null);
  const isOpening = useRef(useNavigationType() === NavigationType.Pop);
  const openedByItself = state?.openedByItself ?? false;
  useEffect(() => {
    if (shown.current === pathname) return;
    // The page the app opens on leaves the focus where the browser puts it, also when it goes on to its newest item.
    isOpening.current &&= shown.current === null || openedByItself;
    shown.current = pathname;
    if (isOpening.current) return;
    // When the newest item was opened by itself, the person came for the list, and its title comes first.
    const titles = openedByItself ? "h1, h2" : "h1";
    const focusTitle = () => {
      // A page that opens with the cursor in a field has made its own choice.
      if (document.activeElement?.matches("input, textarea")) return true;
      const title = main.current!.querySelector<HTMLElement>(titles);
      if (!title) return false;
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
      return true;
    };
    if (focusTitle()) return;
    // A workout that was started or saved just now takes a moment to appear.
    const observer = new MutationObserver(() => focusTitle() && observer.disconnect());
    observer.observe(main.current!, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [main, pathname, openedByItself]);
}

/** Takes messages away when they no longer fit the page, and all of them when the person signs out. */
function usePageMessages(): void {
  const { pathname } = useLocation();
  const { pageChanged, clear } = useNotifyContext();
  useEffect(pageChanged, [pageChanged, pathname]);
  useEffect(() => clear, [clear]);
}

/** Grows with the phone's text size only as far as four labels fit side by side. */
const NAV_TEXT = "min(0.75rem, 17px)";

/** A bar at the bottom of a phone, a rail at the side of a wide screen. */
function Navigation({ hiddenOnPhone }: { hiddenOnPhone: boolean }) {
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{
        display: { xs: hiddenOnPhone ? "none" : "flex", [WIDE]: "flex" },
        flexDirection: { [WIDE]: "column" },
        gap: { [WIDE]: 1.5 },
        pt: { xs: 0, [WIDE]: 3 },
        pb: { xs: "env(safe-area-inset-bottom)", [WIDE]: 0 },
        bgcolor: "surface.nav",
        borderTop: { xs: 1, [WIDE]: 0 },
        // Per width like the border itself, which would reset a plain colour.
        borderColor: { xs: "divider" },
      }}
    >
      {TABS.map((tab) => (
        <NavTab key={tab.to} {...tab} />
      ))}
    </Box>
  );
}

function NavTab({ to, label, Icon, ActiveIcon }: (typeof TABS)[number]) {
  return (
    <ButtonBase
      component={NavLink}
      to={to}
      end={to === "/"}
      sx={{
        flex: { xs: 1, [WIDE]: "none" },
        minWidth: 0,
        flexDirection: "column",
        gap: 0.5,
        py: 1.25,
        fontSize: NAV_TEXT,
        fontWeight: 500,
        color: "text.secondary",
        "& .pill": { display: "grid", placeItems: "center", width: 64, height: 32, borderRadius: 999, transition: "background-color 150ms" },
        // In px, like the pill around it.
        "& svg": { fontSize: 24 },
        "& .active-icon": { display: "none" },
        "@media (hover: hover)": { "&:hover .pill": { bgcolor: "action.hover" } },
        "&.active": { color: "text.primary", fontWeight: 700 },
        "&.active .pill": { bgcolor: "tonal.main", color: "tonal.contrastText" },
        "&.active .icon": { display: "none" },
        "&.active .active-icon": { display: "block" },
      }}
    >
      <span className="pill">
        <Icon className="icon" />
        <ActiveIcon className="active-icon" />
      </span>
      <Box component="span" sx={{ maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {label}
      </Box>
    </ButtonBase>
  );
}

/** Keeps the workout in progress one tap away from anywhere, with the rest counting down. In the rail it is a tile. */
function ResumeBar({ name, startedAt }: { name: string; startedAt: number }) {
  const now = useNow(1_000);
  const rest = useRest();
  const time = rest ? (rest.isOver ? "Rest is over" : `Rest ${formatDuration(rest.leftS)}`) : formatDuration((now - startedAt) / 1_000);
  return (
    <ButtonBase
      component={Link}
      to="/workout"
      sx={{
        flexDirection: { [WIDE]: "column" },
        gap: { xs: 1.5, [WIDE]: 0.5 },
        minWidth: 0,
        minHeight: 56,
        px: { xs: 2, [WIDE]: 0.5 },
        py: 1,
        borderRadius: 3,
        bgcolor: "primary.main",
        color: "primary.contrastText",
        fontSize: { [WIDE]: NAV_TEXT },
      }}
    >
      <FitnessIcon sx={{ fontSize: 24 }} />
      <Box sx={{ flex: 1, minWidth: 0, maxWidth: "100%", textAlign: { [WIDE]: "center" } }}>
        <Typography variant="h3" component="p" noWrap sx={{ fontSize: { [WIDE]: NAV_TEXT } }}>
          {name}
        </Typography>
        <Typography variant="body2" noWrap sx={{ fontSize: { [WIDE]: NAV_TEXT } }}>
          {time}
        </Typography>
      </Box>
      <Box component="span" sx={{ fontWeight: 700 }}>
        Resume
      </Box>
    </ButtonBase>
  );
}
