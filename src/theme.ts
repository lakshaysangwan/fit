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
/** Width of the side navigation, in px. */
export const RAIL_WIDTH = 96;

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
        primary: { main: "#00693E", contrastText: "#FFFFFF" },
        tonal: { main: "#CFE6D7", dark: "#BAD9C5", light: "#E0F0E5", contrastText: "#00301A" },
        hero: { main: "#0A3D27", contrastText: "#FFFFFF", secondary: "#B5D3C2", button: "#7BE8AC", onButton: "#00260F" },
        record: { main: "#FFC53D", dark: "#F0B429", light: "#FFD771", contrastText: "#2B1E00", soft: "#FFEFC2", onSoft: "#5C4300", text: "#805B00" },
        error: { main: "#B3261E" },
        background: { default: "#E9ECE8", paper: "#FFFFFF" },
        surface: { nav: "#F5F7F4", sheet: "#FFFFFF", control: "#E4E9E3", outlineStrong: "#737C75" },
        chart: { line: "#00693E" },
        text: { primary: "#121613", secondary: "#4A524C" },
        divider: "#CBD2CB",
        action: { active: "#4A524C" },
      },
    },
    dark: {
      palette: {
        primary: { main: "#5FE39B", contrastText: "#00260F" },
        tonal: { main: "#1F4A34", dark: "#183C2A", light: "#2A5C42", contrastText: "#BFF0D2" },
        hero: { main: "#123D29", contrastText: "#F2FBF5", secondary: "#A3CBB3", button: "#5FE39B", onButton: "#00260F" },
        record: { main: "#FFC53D", dark: "#F0B429", light: "#FFD771", contrastText: "#2B1E00", soft: "#3B2E08", onSoft: "#FFD771", text: "#FFC53D" },
        error: { main: "#FFB4AB" },
        background: { default: "#0A0D0B", paper: "#1B201D" },
        surface: { nav: "#131715", sheet: "#252B27", control: "#323934", outlineStrong: "#7E8980" },
        chart: { line: "#34B873" },
        text: { primary: "#EDF1EC", secondary: "#A8B1AA" },
        divider: "#39413B",
        action: { active: "#A8B1AA" },
      },
    },
  },
  // `borderRadius: 5` in sx means 20px. Components that use the plain value get theirs below.
  // Radii in use: 4 inside a grouped list, 12 for inputs and rows, 20 for cards, 28 for the hero and sheets, 999 for buttons.
  shape: { borderRadius: 4 },
  typography: {
    fontFamily: SYSTEM_FONT,
    // Capped by the width of the screen, so a long word still fits on one line when text is enlarged.
    h1: { fontSize: "min(2rem, 11vw)", fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.02em" },
    h2: { fontSize: "1.375rem", fontWeight: 700, lineHeight: 1.25 },
    h3: { fontSize: "1rem", fontWeight: 600, lineHeight: 1.4 },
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
        // AppShell focuses the title of a new page. The ring is for people who use a keyboard.
        "h1:focus, h2:focus": { outline: "none" },
        "h1:focus-visible, h2:focus-visible": { ...ring(theme), borderRadius: 4 },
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
        root: { borderRadius: 999, minHeight: TOUCH_TARGET, paddingInline: 20 },
        sizeLarge: { minHeight: 56, fontSize: "1.0625rem", paddingInline: 28 },
      },
    },
    MuiIconButton: { styleOverrides: { root: { width: TOUCH_TARGET, height: TOUCH_TARGET } } },
    MuiCard: { defaultProps: { elevation: 0 }, styleOverrides: { root: { borderRadius: 20 } } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
    MuiMenu: { styleOverrides: { paper: ({ theme }) => ({ borderRadius: 12, ...sheetColor({ theme }) }) } },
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
    MuiMenuItem: { styleOverrides: { root: { minHeight: TOUCH_TARGET } } },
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
