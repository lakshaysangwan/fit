import CalendarIcon from "@mui/icons-material/CalendarMonthOutlined";
import CalendarFilledIcon from "@mui/icons-material/CalendarMonthRounded";
import FitnessIcon from "@mui/icons-material/FitnessCenterRounded";
import HistoryIcon from "@mui/icons-material/HistoryRounded";
import HomeIcon from "@mui/icons-material/HomeOutlined";
import HomeFilledIcon from "@mui/icons-material/HomeRounded";
import ChartIcon from "@mui/icons-material/InsertChartOutlined";
import ChartFilledIcon from "@mui/icons-material/InsertChartRounded";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import SettingsFilledIcon from "@mui/icons-material/SettingsRounded";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Link, NavLink, NavigationType, Outlet, useLocation, useNavigationType } from "react-router";
import { useNow } from "@/lib/hooks";
import { native } from "@/lib/native";
import { useNotifyContext } from "@/lib/notify";
import { useRest, useRestAlert } from "@/lib/rest";
import { useScrollMemory } from "@/lib/scroll";
import { useStore } from "@/lib/store";
import { formatDuration } from "@/lib/units";
import { APP_NAME } from "@shared/app";
import { RAIL_EXPANDED, RAIL_WIDTH, WIDE } from "@/theme";
import { OpenInApp } from "./GetApp";
import { ThumbSlot, useIsUpright } from "./ThumbAction";
import { UpdateNotice } from "./UpdateNotice";

const TABS = [
  { to: "/", label: "Today", Icon: HomeIcon, ActiveIcon: HomeFilledIcon },
  { to: "/week", label: "Week", Icon: CalendarIcon, ActiveIcon: CalendarFilledIcon },
  { to: "/history", label: "History", Icon: HistoryIcon, ActiveIcon: HistoryIcon },
  { to: "/progress", label: "Progress", Icon: ChartIcon, ActiveIcon: ChartFilledIcon },
  { to: "/settings", label: "Settings", Icon: SettingsIcon, ActiveIcon: SettingsFilledIcon },
];
/** Pages that take the whole phone screen, where the navigation would only be in the way. */
const FULL_SCREEN = /^\/(workout|routines\/.+|history\/.+\/edit)$/;

export function AppShell() {
  const { pathname } = useLocation();
  const { active } = useStore();
  const isFullScreen = FULL_SCREEN.test(pathname);
  const [thumbSlot, setThumbSlot] = useState<HTMLElement | null>(null);
  // On Today the card of the workout has this button where there is no room for it down here.
  const canResume = useIsUpright() || pathname !== "/";
  const main = useScrollMemory<HTMLElement>("main", pathname);
  usePageFocus(main);
  usePageMessages();
  useRestAlert();
  return (
    <Box sx={{ display: "flex", flexDirection: { xs: "column-reverse", [WIDE]: "row" }, height: "100dvh", bgcolor: "background.default" }}>
      <Box
        sx={{
          flexShrink: 0,
          display: "flex",
          flexDirection: { xs: "column-reverse", [WIDE]: "column" },
          width: { [WIDE]: 96 },
          [RAIL_EXPANDED]: { width: RAIL_WIDTH },
          overflowY: { [WIDE]: "auto" },
          bgcolor: { [WIDE]: "surface.nav" },
          borderRight: { [WIDE]: 1 },
          borderColor: { [WIDE]: "divider" },
        }}
      >
        <Navigation hiddenOnPhone={isFullScreen} />
        {/* Beside the page rather than over it, so the last buttons of a page are never hidden underneath. */}
        <Box sx={{ display: "grid", gap: 1, mt: { [WIDE]: "auto" }, px: { xs: 2, [WIDE]: 1 }, py: 1, "&:empty": { display: "none" } }}>
          <UpdateNotice isHidden={isFullScreen || (!!native && !!active)} otherwise={pathname === "/" && !active && <OpenInApp />} />
          {active && canResume && !isFullScreen && <ResumeBar name={active.name} startedAt={active.startedAt} />}
        </Box>
      </Box>
      <Box ref={main} component="main" sx={{ order: 2, flex: 1, minWidth: 0, minHeight: 0, overflowY: "auto", pt: "env(safe-area-inset-top)" }}>
        <ThumbSlot value={thumbSlot}>
          <Outlet />
        </ThumbSlot>
      </Box>
      {/* Read after the page it belongs to, and seen between the page and the navigation. */}
      <Box ref={setThumbSlot} sx={{ order: 1, flexShrink: 0, px: 2, py: 1, "&:empty": { display: "none" } }} />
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

const NAV_TEXT = "min(0.75rem, 3.45vw, 15px)";

/** Phone tabs, a compact rail on tablets and full labels alongside icons on desktop. */
function Navigation({ hiddenOnPhone }: { hiddenOnPhone: boolean }) {
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{
        display: { xs: hiddenOnPhone ? "none" : "flex", [WIDE]: "flex" },
        flexDirection: { [WIDE]: "column" },
        flexShrink: 0,
        gap: { [WIDE]: 0.75 },
        px: { xs: 0.5, [WIDE]: 1.5 },
        pt: { xs: 0.5, [WIDE]: 3 },
        pb: { xs: "max(4px, env(safe-area-inset-bottom))", [WIDE]: 2 },
        bgcolor: "surface.nav",
        borderTop: { xs: 1, [WIDE]: 0 },
        borderColor: { xs: "divider" },
      }}
    >
      <Box sx={{ display: { xs: "none", [WIDE]: "flex" }, alignItems: "center", justifyContent: "center", gap: 1.25, mb: 3, [RAIL_EXPANDED]: { justifyContent: "start", pl: 1.5 } }}>
        <Box component="img" src="/icon.svg" alt="" width={36} height={36} />
        <Typography component="span" sx={{ display: "none", [RAIL_EXPANDED]: { display: "block" }, fontSize: "1.625rem", fontWeight: 800, letterSpacing: "-0.045em" }}>
          {APP_NAME}
        </Typography>
      </Box>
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
        gap: 0.25,
        py: 1,
        minHeight: 50,
        borderRadius: 3,
        fontSize: NAV_TEXT,
        fontWeight: 500,
        color: "text.secondary",
        transition: "background-color 150ms, color 150ms",
        "& svg": { fontSize: 23 },
        "& .active-icon": { display: "none" },
        "@media (hover: hover)": { "&:hover": { bgcolor: "action.hover" } },
        "&.active": { color: "primary.main", fontWeight: 700, bgcolor: "tonal.main" },
        "&.active .icon": { display: "none" },
        "&.active .active-icon": { display: "block" },
        [RAIL_EXPANDED]: {
          flexDirection: "row",
          justifyContent: "flex-start",
          gap: 1.75,
          px: 2,
          fontSize: "min(0.975rem, 22px)",
          "& svg": { fontSize: 22 },
        },
      }}
    >
      <Icon className="icon" />
      <ActiveIcon className="active-icon" />
      {label}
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
