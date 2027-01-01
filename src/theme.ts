import { createTheme, type Theme } from "@mui/material/styles";
import type { CSSProperties } from "react";
import { isIos } from "./lib/platform";

/** The one big card that says what to do next. */
interface HeroColors {
  main: string;
  contrastText: string;
  secondary: string;
  button: string;
  onButton: string;
}
/** Layers other than the page (`background.default`) and cards (`background.paper`). */
interface SurfaceColors {
  nav: string;
  sheet: string;
  /** The log panel of a workout. It stays on top of the cards, so it must not look like one of them. */
  panel: string;
  /** What `control` is inside that panel. */
  panelControl: string;
  /** Steppers and other quiet controls. Only inside a card or sheet: on the page itself it would not show. */
  control: string;
  /** Edges that must be seen, such as input borders and the rings of sets still to do. */
  outlineStrong: string;
}
/** Gold is kept for personal records. `text` is the shade that is readable as text or an icon on a card. */
interface RecordExtras {
  soft: string;
  onSoft: string;
  text: string;
}
/** Sizes for numbers, which are the content of this app. `display` is the session name in the hero. */
type NumberVariant = "numeralXL" | "numeralL" | "numeralM" | "numeralS" | "display";

declare module "@mui/material/styles" {
  interface Palette {
    /** Soft green for selected things and secondary buttons (Material 3's "primary container"). */
    tonal: Palette["primary"];
    record: Palette["primary"] & RecordExtras;
    hero: HeroColors;
    surface: SurfaceColors;
    /** Chart lines. In dark mode the button green is too bright for a thin line. */
    chart: { line: string };
  }
  interface PaletteOptions {
    tonal?: PaletteOptions["primary"];
    record?: PaletteOptions["primary"] & RecordExtras;
    hero?: HeroColors;
    surface?: SurfaceColors;
    chart?: { line: string };
  }
  interface TypographyVariants extends Record<NumberVariant, CSSProperties> {}
  interface TypographyVariantsOptions extends Partial<Record<NumberVariant, CSSProperties>> {}
}
declare module "@mui/material/Typography" {
  interface TypographyPropsVariantOverrides extends Record<NumberVariant, true> {}
}
declare module "@mui/material/Button" {
  interface ButtonPropsColorOverrides {
    tonal: true;
  }
}
declare module "@mui/material/Chip" {
  interface ChipPropsColorOverrides {
    tonal: true;
    record: true;
  }
}

/** Material's minimum touch target. */
export const TOUCH_TARGET = 48;
/** Above this width the app uses side navigation and side-by-side layouts. */
export const WIDE = "md";
/** Width of the expanded navigation in px, and the point at which its labels fit. */
export const RAIL_WIDTH = 200;
export const RAIL_EXPANDED = "@media (min-width: 1100px)";

/** Keep the whole row tappable while the hover, press and selection colours sit inside the card. */
export const rowAction = {
  border: "4px solid transparent",
  backgroundClip: "padding-box",
  borderRadius: "14px",
  px: 1.5,
  py: 0.75,
  transition: "background-color 140ms",
  "@media (hover: hover)": { "&:hover": { bgcolor: "action.hover" } },
  "&.Mui-focusVisible": { outlineOffset: -5 },
} as const;

/** The phone's own font: Roboto on Android, San Francisco on iPhone, Segoe UI on Windows. */
const SYSTEM_FONT = 'Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
const TIGHT = "-0.03em";

const ring = (theme: Theme) => ({ outline: `3px solid ${theme.vars!.palette.primary.main}`, outlineOffset: 2 });
const sheetColor = ({ theme }: { theme: Theme }) => ({ backgroundColor: theme.vars!.palette.surface.sheet });

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "data-theme" },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: "#007A55", dark: "#006445", contrastText: "#FFFFFF" },
        tonal: { main: "#DAF5E8", dark: "#C2EED8", light: "#EDFAF4", contrastText: "#06563D" },
        hero: { main: "#0B382E", contrastText: "#FFFFFF", secondary: "#BCDCD1", button: "#76EAB6", onButton: "#052C20" },
        record: { main: "#FFC53D", dark: "#F0B429", light: "#FFD771", contrastText: "#2B1E00", soft: "#FFEFC2", onSoft: "#5C4300", text: "#805B00" },
        error: { main: "#B3261E" },
        background: { default: "#F6F8F9", paper: "#FFFFFF" },
        surface: { nav: "#FFFFFF", sheet: "#FFFFFF", panel: "#E8EDEE", panelControl: "#DAE3E3", control: "#EDF2F2", outlineStrong: "#738681" },
        chart: { line: "#007A55" },
        text: { primary: "#122622", secondary: "#536661" },
        divider: "#DEE6E4",
        action: { active: "#536661", hover: "rgba(0, 122, 85, 0.065)" },
      },
    },
    dark: {
      palette: {
        primary: { main: "#65E5AE", dark: "#49CE96", contrastText: "#052C20" },
        tonal: { main: "#164839", dark: "#12533F", light: "#25604D", contrastText: "#BAF5D9" },
        hero: { main: "#103C32", contrastText: "#F2FBF5", secondary: "#AAD8C8", button: "#65E5AE", onButton: "#052C20" },
        record: { main: "#FFC53D", dark: "#F0B429", light: "#FFD771", contrastText: "#2B1E00", soft: "#3B2E08", onSoft: "#FFD771", text: "#FFC53D" },
        error: { main: "#FFB4AB" },
        background: { default: "#0E1515", paper: "#182120" },
        surface: { nav: "#131C1B", sheet: "#1D2927", panel: "#243230", panelControl: "#35443F", control: "#2A3735", outlineStrong: "#849792" },
        chart: { line: "#4BD29D" },
        text: { primary: "#F1F8F6", secondary: "#ADC0BA" },
        divider: "#30403D",
        action: { active: "#ADC0BA", hover: "rgba(101, 229, 174, 0.095)" },
      },
    },
  },
  // In sx, borderRadius: 3 for controls and 4 for cards.
  shape: { borderRadius: 4 },
  typography: {
    fontFamily: SYSTEM_FONT,
    // Capped by the width of the screen, so a long word still fits on one line when text is enlarged.
    h1: { fontSize: "min(2rem, 11vw)", fontWeight: 700, lineHeight: 1.15, letterSpacing: TIGHT },
    h2: { fontSize: "1.375rem", fontWeight: 700, lineHeight: 1.25, letterSpacing: "-0.02em" },
    h3: { fontSize: "1rem", fontWeight: 600, lineHeight: 1.4, letterSpacing: "-0.01em" },
    button: { textTransform: "none", fontWeight: 600, fontSize: "0.9375rem" },
    // Variants added here do not get the font on their own.
    numeralXL: { fontFamily: SYSTEM_FONT, fontSize: "4rem", fontWeight: 700, lineHeight: 1, letterSpacing: TIGHT },
    numeralL: { fontFamily: SYSTEM_FONT, fontSize: "2.75rem", fontWeight: 700, lineHeight: 1, letterSpacing: TIGHT },
    numeralM: { fontFamily: SYSTEM_FONT, fontSize: "2.25rem", fontWeight: 700, lineHeight: 1.1, letterSpacing: TIGHT },
    numeralS: { fontFamily: SYSTEM_FONT, fontSize: "1.125rem", fontWeight: 600, lineHeight: 1.3 },
    display: { fontFamily: SYSTEM_FONT, fontSize: "3rem", fontWeight: 700, lineHeight: 1, letterSpacing: TIGHT },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: (theme) => ({
        // Digits keep one width, so a running clock or a changing weight does not shift around.
        body: { fontVariantNumeric: "tabular-nums", overscrollBehaviorY: "none" },
        a: { color: theme.vars!.palette.primary.main },
        // AppShell moves the focus to the title of a new page, for screen readers and so that Tab goes on from there. Nobody
        // can act on a title, so it has no ring. Browsers would draw one after typing, such as when signing in.
        'h1[tabindex="-1"]:focus, h2[tabindex="-1"]:focus': { outline: "none" },
        "@media (prefers-reduced-motion: reduce)": { "*, *::before, *::after": { animationDuration: "0.01ms !important", transitionDuration: "0.01ms !important" } },
      }),
    },
    MuiTypography: { defaultProps: { variantMapping: { numeralXL: "p", numeralL: "p", numeralM: "p", numeralS: "span", display: "h2" } } },
    MuiButtonBase: {
      // Ripples are an Android gesture; on an iPhone they look out of place.
      defaultProps: { disableRipple: isIos },
      // Browsers give buttons a small font of their own, so it has to be inherited explicitly.
      styleOverrides: { root: ({ theme }) => ({ fontFamily: "inherit", fontSize: "inherit", "&.Mui-focusVisible": ring(theme) }) },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 12, minHeight: TOUCH_TARGET, paddingInline: 20 },
        sizeLarge: { minHeight: 56, fontSize: "1.0625rem", paddingInline: 28 },
      },
    },
    MuiIconButton: { styleOverrides: { root: { width: TOUCH_TARGET, height: TOUCH_TARGET } } },
    MuiCard: { defaultProps: { variant: "outlined" }, styleOverrides: { root: { borderRadius: 16 } } },
    MuiCardActionArea: {
      styleOverrides: {
        root: { "&.Mui-focusVisible": { outlineOffset: -5 }, "& .MuiTouchRipple-root": { inset: 4, borderRadius: 11 } },
        focusHighlight: ({ theme }) => ({ inset: 4, borderRadius: 11, backgroundColor: theme.vars!.palette.primary.main }),
      },
    },
    MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
    MuiMenu: {
      styleOverrides: {
        paper: ({ theme }) => ({
          ...sheetColor({ theme }),
          borderRadius: 14,
          border: `1px solid ${theme.vars!.palette.divider}`,
          boxShadow: "0 8px 24px rgba(8, 32, 26, 0.14)",
        }),
        list: { padding: 5 },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: { borderRadius: 12 },
        notchedOutline: ({ theme }) => ({ borderColor: theme.vars!.palette.surface.outlineStrong }),
      },
    },
    MuiAlert: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiSnackbarContent: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: 12,
          fontSize: "1rem",
          flexWrap: "nowrap",
          backgroundColor: theme.vars!.palette.text.primary,
          color: theme.vars!.palette.background.paper,
          // White on dark would be the brightest thing on the screen.
          ...theme.applyStyles("dark", { backgroundColor: theme.vars!.palette.surface.control, color: theme.vars!.palette.text.primary }),
        }),
        action: ({ theme }) => ({ color: theme.vars!.palette.hero.button }),
      },
    },
    // Every option is a surface of its own, so the row can wrap when the text is large. Made for cards and sheets.
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: { display: "flex", flexWrap: "wrap", gap: 4, borderRadius: 12 },
        // Equal widths, except that no label is ever cut.
        grouped: { flex: `1 1 ${TOUCH_TARGET}px`, width: TOUCH_TARGET, minWidth: "max-content", margin: 0, borderRadius: 12, border: 0 },
      },
    },
    MuiChip: { styleOverrides: { root: { borderRadius: 12, fontWeight: 500 }, clickable: { height: 40 } } },
    MuiDialogTitle: { styleOverrides: { root: { padding: "24px 24px 12px", fontSize: "1.375rem", fontWeight: 700, lineHeight: 1.25 } } },
    MuiDialogContentText: { styleOverrides: { root: ({ theme }) => ({ color: theme.vars!.palette.text.secondary }) } },
    MuiDialogActions: { styleOverrides: { root: { flexWrap: "wrap" } } },
    MuiDialog: { styleOverrides: { paper: ({ theme }) => ({ borderRadius: 28, ...sheetColor({ theme }) }), paperFullScreen: { borderRadius: 0 } } },
    MuiListItemButton: { styleOverrides: { root: { minHeight: 56, borderRadius: 12 } } },
    MuiMenuItem: { styleOverrides: { root: { minHeight: TOUCH_TARGET, borderRadius: 9, whiteSpace: "normal", overflowWrap: "anywhere" } } },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          minWidth: TOUCH_TARGET,
          minHeight: TOUCH_TARGET,
          paddingInline: 8,
          border: 0,
          borderRadius: 12,
          textTransform: "none",
          lineHeight: 1.4,
          backgroundColor: theme.vars!.palette.surface.control,
          color: theme.vars!.palette.text.secondary,
          "&.Mui-selected, &.Mui-selected:hover": { backgroundColor: theme.vars!.palette.tonal.main, color: theme.vars!.palette.tonal.contrastText },
        }),
      },
    },
  },
});
